import os

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from app import deployment
from app.access_log import protect_access_log
from app.body_limit import BodyLimit
from app.config import settings
from app.cors import allowed_origins
from app.database import engine, Base
from app.errors import validation_error
from app.routers import (
    auth_router,
    campaigns_router,
    donations_router,
    updates_router,
    payouts_router,
    ai_router,
    admin_router,
    documents_router
)

# Every check of the settings comes before the database is touched.
deployment.check()
ALLOWED_ORIGINS = allowed_origins(os.getenv("CORS_ALLOWED_ORIGINS"))
protect_access_log()

# Initialize database schema tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="""
# India Crowdfunding API with AI Trust & Authenticity Verification

Production-ready backend platform mirroring leading Indian crowdfunding architectures (Milaap / Ketto / ImpactGuru style).

### Key Modules:
- **Campaigns in INR (₹)**: Goal tracking in Lakhs/Crores, hospital UHID verification, direct hospital bank settlement, 80G tax exempt badges.
- **AI Indian Trust & Verification**: Automated multi-factor authenticity scoring (cost plausibility benchmarking against Indian hospital averages like AIIMS, Tata Memorial, Apollo, Fortis; entity specificity; fake ayurvedic / personal UPI red-flag detection).
- **Indian Payments (UPI / Netbanking / RuPay)**: Real-time donation processing via UPI (GPay, PhonePe, Paytm, BHIM) and Netbanking, 0% platform fee, 80G tax deduction receipts with donor PAN card compliance.
- **Updates & Milestones**: Clinical recovery updates and pharmacy/hospital receipt proofs.
- **Indian Payouts**: Secure withdrawals via NEFT / IMPS / RTGS with 11-digit IFSC code verification or Direct Hospital Account settlement.
- **AI Story Assistant**: Converts rough Hindi/English notes into transparent, high-trust fundraising pitches with itemized INR budget breakdowns.
- **Admin Trust & Safety**: Moderator triage queue for flagged or borderline campaigns.
    """,
    # The list of every route is for developers; a real server doesn't publish it.
    docs_url="/docs" if deployment.is_development() else None,
    redoc_url="/redoc" if deployment.is_development() else None,
    openapi_url="/openapi.json" if deployment.is_development() else None
)

app.add_exception_handler(RequestValidationError, validation_error)

app.add_middleware(BodyLimit)

# Only the listed websites may call the API from a browser. Sign-in uses the Authorization header, never cookies, so
# browsers are not allowed to send credentials of their own.
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Authorization", "Content-Type"],
)

# The API answers with data, never with pages, so a browser has no reason to run, load or frame anything from it.
API_POLICY = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
DOCS_PAGES = ("/docs", "/redoc")

@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if not request.url.path.startswith(DOCS_PAGES):
        response.headers["Content-Security-Policy"] = API_POLICY
    # Answers can hold donors' details; no browser or proxy may keep a copy.
    response.headers["Cache-Control"] = "no-store"
    return response

# Register API Routers
app.include_router(auth_router, prefix=settings.API_PREFIX)
app.include_router(campaigns_router, prefix=settings.API_PREFIX)
app.include_router(donations_router, prefix=settings.API_PREFIX)
app.include_router(updates_router, prefix=settings.API_PREFIX)
app.include_router(payouts_router, prefix=settings.API_PREFIX)
app.include_router(ai_router, prefix=settings.API_PREFIX)
app.include_router(admin_router, prefix=settings.API_PREFIX)
app.include_router(documents_router, prefix=settings.API_PREFIX)

# Development-only hybrid v4 endpoints: hidden from the schema and 404 unless SEVAFUND_DEV_HYBRID_V4=1
from app.routers.dev_hybrid_v4 import router as dev_hybrid_v4_router  # noqa: E402
app.include_router(dev_hybrid_v4_router, prefix=settings.API_PREFIX)

@app.get("/", tags=["Health"])
def root_index():
    if not deployment.is_development():
        return {"status": "healthy"}
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "documentation": "/docs",
        "endpoints": {
            "campaigns": f"{settings.API_PREFIX}/campaigns",
            "ai_verification": f"{settings.API_PREFIX}/ai/verify-request",
            "ai_story_enhancer": f"{settings.API_PREFIX}/ai/enhance-story",
            "cost_benchmarking": f"{settings.API_PREFIX}/ai/benchmark-cost",
            "admin_flagged": f"{settings.API_PREFIX}/admin/flagged"
        }
    }

@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "up",
        "version": settings.APP_VERSION,
        "ai_engine": "active"
    }
