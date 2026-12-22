import datetime
import logging
import os
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status, Header
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.database import get_db
from app.models.user import User
from app.models.otp import OTPRecord
from app.models.audit_log import AdminAuditLog
from app.config import settings
from app.schemas.user import (
    UserRegister,
    UserLogin,
    UserResponse,
    TokenResponse,
    GoogleAuthRequest,
    OTPSendRequest,
    OTPSendResponse,
    OTPVerifyRequest,
    MakeAdminRequest
)
from app.services.security import (
    hash_password,
    verify_password,
    create_access_token,
    password_mark,
    normalize_indian_phone,
    generate_secure_otp,
    hash_otp,
    verify_otp_hash,
    verify_google_id_token,
    GoogleSignInUnavailable,
    InvalidGoogleToken,
    google_client_id
)
from app.services import rate_limit
from app.services.auth_dependencies import (
    get_current_user,
    get_current_user_optional,
    require_admin
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def session_token(user: User) -> str:
    """The token every way of signing in returns.  It names the account; the role always comes from the database."""
    return create_access_token({"sub": str(user.id), "pwd": password_mark(user.hashed_password)})

# ==============================================================================
# Email & Password Registration & Login
# ==============================================================================

@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(user_in: UserRegister, request: Request, db: Session = Depends(get_db)):
    """Registers a new user with email and secure password."""
    rate_limit.REGISTRATIONS.use(rate_limit.network(request))
    email_clean = user_in.email.strip().lower()
    existing = db.query(User).filter(User.email == email_clean).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists."
        )

    phone_clean = None
    if user_in.phone_number:
        try:
            phone_clean = normalize_indian_phone(user_in.phone_number)
            existing_phone = db.query(User).filter(User.phone_number == phone_clean).first()
            if existing_phone:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="An account with this phone number already exists."
                )
        except ValueError as e:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    user = User(
        email=email_clean,
        phone_number=phone_clean,
        hashed_password=hash_password(user_in.password),
        full_name=user_in.full_name.strip(),
        avatar_url=user_in.avatar_url,
        role="USER",
        is_identity_verified=False
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = session_token(user)
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user)
    )

@router.post("/login", response_model=TokenResponse)
def login(login_in: UserLogin, request: Request, db: Session = Depends(get_db)):
    """Authenticates a user with email and password and returns a JWT token."""
    email_clean = login_in.email.strip().lower()
    network = rate_limit.network(request)
    # Both count as failures until the password turns out to be right. The answer is the same whether the account exists.
    rate_limit.FAILED_SIGN_INS.use(email_clean, network)
    rate_limit.FAILED_SIGN_INS_NETWORK.use(network)
    user = db.query(User).filter(User.email == email_clean).first()
    if not user or not user.hashed_password or not verify_password(login_in.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password."
        )
    rate_limit.FAILED_SIGN_INS.forget(email_clean, network)
    rate_limit.FAILED_SIGN_INS_NETWORK.give_back(network)

    token = session_token(user)
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user)
    )

# ==============================================================================
# Google OAuth 2.0 Authentication
# ==============================================================================

@router.post("/google", response_model=TokenResponse)
def google_auth(auth_in: GoogleAuthRequest, request: Request, db: Session = Depends(get_db)):
    """
    Authenticates or registers a user via Google ID Token.
    Verifies the cryptographic signature against Google's public keys.
    """
    network = rate_limit.network(request)
    rate_limit.FAILED_SIGN_INS_NETWORK.use(network)
    try:
        payload = verify_google_id_token(auth_in.id_token)
    except GoogleSignInUnavailable as e:
        rate_limit.FAILED_SIGN_INS_NETWORK.give_back(network)
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(e))
    except InvalidGoogleToken:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Google ID token.")
    rate_limit.FAILED_SIGN_INS_NETWORK.give_back(network)

    google_id = payload.get("sub")
    email = payload.get("email", "").lower().strip()
    name = payload.get("name", "Google Supporter")
    picture = payload.get("picture")

    # Find existing user by google_id or email
    user = None
    if google_id:
        user = db.query(User).filter(User.google_id == google_id).first()
    if not user and email:
        user = db.query(User).filter(User.email == email).first()

    if user:
        # Registering never proved whose address this is; Google just did. Whoever registered it may be a stranger, so
        # their password, the sessions it opened and their mobile number stop working here.
        if not user.is_email_verified and user.hashed_password:
            user.hashed_password = None
            user.phone_number = None
            user.is_phone_verified = False
        # Link google_id if not present
        if not user.google_id and google_id:
            user.google_id = google_id
        if picture and not user.avatar_url:
            user.avatar_url = picture
        user.is_email_verified = True
        user.is_identity_verified = True
        db.commit()
        db.refresh(user)
    else:
        # Create new verified user
        user = User(
            email=email or None,
            google_id=google_id,
            full_name=name,
            avatar_url=picture,
            role="USER",
            is_email_verified=True,
            is_identity_verified=True
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    token = session_token(user)
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user)
    )

# ==============================================================================
# Indian Mobile OTP Authentication (6-digit crypto OTP)
# ==============================================================================

PHONE_SIGN_IN_UNAVAILABLE = ("Phone verification is temporarily unavailable. "
                             "Please sign in with your email and password.")


@router.get("/methods")
def sign_in_methods():
    """Which sign-in methods this server can offer.  Email and password is always the primary method; Google only
    when a client ID is configured; phone OTP only when an SMS provider is configured (a configured provider can
    still fail, for example with exhausted credits, in which case /otp/send reports it as unavailable)."""
    from app.services.sms_service import sms_configured
    return {"primary": "password", "password": True, "google": google_client_id() is not None,
            "phone_otp": sms_configured()}


@router.post("/otp/send", response_model=OTPSendResponse)
async def send_otp(req: OTPSendRequest, request: Request, db: Session = Depends(get_db)):
    """
    Sends a 6-digit OTP to an Indian mobile number (+91XXXXXXXXXX).
    Features rate limiting (max 3 attempts per 10 minutes) and secure hash storage.
    Sends real SMS if FAST2SMS_API_KEY or TWILIO credentials are set.
    """
    try:
        phone = normalize_indian_phone(req.phone_number)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    from app.services.sms_service import send_real_sms_otp, sms_configured
    if not sms_configured():           # no provider: generate nothing, contact nobody
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=PHONE_SIGN_IN_UNAVAILABLE)

    # Rate limiting: max 3 OTP requests per 10 minutes per phone
    ten_minutes_ago = datetime.datetime.utcnow() - datetime.timedelta(minutes=10)
    recent_otps_count = (
        db.query(OTPRecord)
        .filter(OTPRecord.phone_number == phone, OTPRecord.created_at >= ten_minutes_ago)
        .count()
    )
    if recent_otps_count >= 3:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many OTP requests. Please wait 10 minutes before requesting again."
        )

    rate_limit.SMS_CODES.use(rate_limit.network(request))      # every message costs money and reaches somebody's phone

    # Generate secure 6-digit OTP
    otp_code = generate_secure_otp()
    otp_hash = hash_otp(otp_code)
    expires_at = datetime.datetime.utcnow() + datetime.timedelta(minutes=5)

    otp_record = OTPRecord(
        phone_number=phone,
        otp_code_hash=otp_hash,
        expires_at=expires_at
    )
    db.add(otp_record)
    db.commit()

    # Trigger SMS dispatch (Fast2SMS / Twilio).  Neither the code nor the provider response is logged.
    sms_status = await send_real_sms_otp(phone, otp_code)

    sms_success = sms_status.get("success", False) is True
    sms_provider = sms_status.get("provider", "UNKNOWN")

    # The code reaches the user only by SMS; it is never returned in the API response (not even in DEBUG).
    # Without a working SMS provider (including the "SIMULATION" fallback) phone sign-in fails closed.
    if not sms_success or sms_provider == "SIMULATION":
        otp_record.expires_at = datetime.datetime.utcnow()      # unusable, still counts towards the rate limit
        db.commit()
        logger.warning("SMS OTP delivery failed via %s; phone verification unavailable", sms_provider)
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=PHONE_SIGN_IN_UNAVAILABLE)

    return OTPSendResponse(
        phone_number=phone,
        message=f"OTP sent to {phone} via {sms_provider}. Valid for 5 minutes.",
        expires_in_seconds=300,
        dev_otp=None
    )

@router.post("/otp/verify", response_model=TokenResponse)
def verify_otp(req: OTPVerifyRequest, request: Request, db: Session = Depends(get_db)):
    """
    Verifies a 6-digit OTP for an Indian mobile number.
    Logs in or registers the user, locks after 5 failed attempts.
    """
    try:
        phone = normalize_indian_phone(req.phone_number)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    rate_limit.SMS_GUESSES.use(rate_limit.network(request))
    now = datetime.datetime.utcnow()
    # Find latest unverified OTP for this phone
    record = (
        db.query(OTPRecord)
        .filter(OTPRecord.phone_number == phone, OTPRecord.is_verified == False)
        .order_by(desc(OTPRecord.created_at))
        .first()
    )

    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new OTP."
        )

    if record.expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Please request a new OTP."
        )

    # Count the attempt in the database before checking it, in one step: guesses sent at the same moment each used to see
    # the old count, so more than five could be tried.
    counted = (
        db.query(OTPRecord)
        .filter(OTPRecord.id == record.id, OTPRecord.attempts < 5)
        .update({OTPRecord.attempts: OTPRecord.attempts + 1}, synchronize_session=False)
    )
    db.commit()
    if counted != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum verification attempts exceeded. Please request a new OTP."
        )

    # Verify code
    is_valid = verify_otp_hash(req.otp, record.otp_code_hash)
    if not is_valid:
        remaining = 5 - record.attempts
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid OTP code. {remaining} attempt(s) remaining."
        )

    # Mark OTP as successfully verified
    record.is_verified = True
    db.commit()

    # Find or create user
    user = db.query(User).filter(User.phone_number == phone).first()
    if not user:
        user = User(
            phone_number=phone,
            full_name=req.full_name.strip() if req.full_name else f"Supporter {phone[-4:]}",
            role="USER",
            is_phone_verified=True,
            is_identity_verified=True
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif not user.is_phone_verified:
        # Somebody typed this number when registering with an email address. It may not have been its owner, so the code
        # doesn't open that account, which its creator can also open with their password.
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This number was added to an account that signs in with email. Please sign in with that email address."
        )
    else:
        user.is_identity_verified = True
        if req.full_name and (not user.full_name or user.full_name.startswith("Supporter")):
            user.full_name = req.full_name.strip()
        db.commit()
        db.refresh(user)

    token = session_token(user)
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user)
    )

# ==============================================================================
# Profile & Admin Promotion
# ==============================================================================

@router.get("/me", response_model=UserResponse)
def get_profile(current_user: User = Depends(get_current_user)):
    """Returns the authenticated user's profile."""
    return UserResponse.model_validate(current_user)

@router.post("/promote-admin", response_model=UserResponse)
def promote_user_to_admin(
    req: MakeAdminRequest,
    request: Request,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    ADMIN ONLY: an authenticated administrator promotes another user to ADMIN; every promotion is written to the
    admin audit log.  No shared secret (in particular not SECRET_KEY) grants administrator rights.  The first
    administrator is created by an operator with direct database access (locally: seed_data.py).
    """
    user = db.query(User).filter(User.id == req.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if user.role == "ADMIN":
        return UserResponse.model_validate(user)

    previous_role = user.role
    user.role = "ADMIN"
    db.add(AdminAuditLog(
        admin_id=current_admin.id,
        action="USER_PROMOTED_TO_ADMIN",
        target_type="USER",
        target_id=user.id,
        previous_status=previous_role,
        new_status="ADMIN",
        reason=req.reason or "Promoted by an administrator",
        ip_address=request.client.host if request.client else None
    ))
    db.commit()
    db.refresh(user)
    return UserResponse.model_validate(user)
