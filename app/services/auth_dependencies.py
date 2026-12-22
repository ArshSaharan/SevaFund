import hmac
import time
from typing import Optional
from fastapi import Depends, HTTPException, Header, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.services.security import decode_access_token, password_mark

MODERATOR_ROLES = ("ADMIN", "TRUST_REVIEWER")
# A stolen moderator token opens donors' details and approves fundraisers, so it lasts a working day, not a week.
MODERATOR_SESSION_SECONDS = 12 * 60 * 60

def get_current_user_optional(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db)
) -> Optional[User]:
    """
    Extracts and validates user from Authorization: Bearer <token>.
    Only JWTs signed by this server identify anyone; every other token is treated as signed out.
    """
    if not authorization:
        return None
        
    token = authorization.strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()
        
    if not token:
        return None

    payload = decode_access_token(token)
    if payload and "sub" in payload:
        try:
            user_id = int(payload["sub"])
            user = db.query(User).filter(User.id == user_id).first()
            # Tokens issued before this mark existed don't carry it; they expire within 7 days of the update.
            if user and ("pwd" not in payload or hmac.compare_digest(str(payload["pwd"]), password_mark(user.hashed_password))):
                too_old = user.role in MODERATOR_ROLES and time.time() - payload["iat"] > MODERATOR_SESSION_SECONDS
                return None if too_old else user
        except (ValueError, TypeError):
            pass

    return None

def get_current_user(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db)
) -> User:
    """
    Strictly requires an authenticated user.
    If no authorization header or invalid token is supplied, raises HTTP 401.
    """
    user = get_current_user_optional(authorization, db)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials are required or have expired.",
            headers={"WWW-Authenticate": "Bearer"}
        )
    return user

def require_admin(
    current_user: User = Depends(get_current_user)
) -> User:
    """
    Strict Role-Based Access Control: ONLY administrators can access.
    Non-admin users receive a strict 403 Forbidden.
    """
    if current_user.role != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Admin privileges required. Only platform administrators can accept or reject fundraisers."
        )
    return current_user

def require_trust_reviewer_or_admin(
    current_user: User = Depends(get_current_user)
) -> User:
    """
    Requires either TRUST_REVIEWER or ADMIN role.
    """
    if current_user.role not in MODERATOR_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Moderator or Administrator access required."
        )
    return current_user
