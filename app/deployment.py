"""Is this a real server, or somebody's own computer?

APP_ENV=development means somebody's own computer; `python run.py` sets it.  Anything else, including nothing at all, counts
as production, so that forgetting the setting is safe.
"""
import logging
import os
from typing import List

from app.config import settings
from app.services import dev_hybrid_v4_flag
from app.services.payment_service import razorpay_credentials, webhook_secret
from app.services.security import google_client_id

logger = logging.getLogger(__name__)


class UnsafeDeployment(RuntimeError):
    """Raised at start-up, before the database is opened.  Names settings, never their values."""


def is_development() -> bool:
    return os.getenv("APP_ENV", "").strip().lower() == "development"


def problems() -> List[str]:
    """What must be put right before this may run as a real server.  SECRET_KEY and CORS_ALLOWED_ORIGINS have checks of
    their own (app/services/security.py, app/cors.py), which apply to development too."""
    found = []
    if not os.getenv("DATABASE_URL", "").strip():
        found.append("DATABASE_URL is not set. Without it, donations would go into a new file beside the code.")
    if dev_hybrid_v4_flag.enabled():
        found.append(f"{dev_hybrid_v4_flag.FLAG} is an experiment for development only. Remove it.")
    if "*" in os.getenv("FORWARDED_ALLOW_IPS", ""):
        found.append("FORWARDED_ALLOW_IPS trusts every address, so visitors could invent theirs and avoid every limit. "
                     "Give the proxy's address or network instead.")
    return found


def switched_off() -> List[str]:
    """Features whose keys are missing.  They refuse requests by themselves; this is so that nobody has to find out from
    a donor."""
    checks = {
        "online donations (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET)": razorpay_credentials(),
        "Razorpay's own confirmation of payments (RAZORPAY_WEBHOOK_SECRET)": webhook_secret(),
        "Google sign-in (GOOGLE_CLIENT_ID)": google_client_id(),
        "the AI check and writing tool (GEMINI_API_KEY)": settings.GEMINI_API_KEY.strip(),
    }
    return [name for name, configured in checks.items() if not configured]


def check() -> None:
    if is_development():
        return
    found = problems()
    if found:
        raise UnsafeDeployment("Refusing to start. " + " ".join(found) + " (On your own computer, use `python run.py`.)")
    off = switched_off()
    if off:
        logger.warning("Not configured, so switched off: %s", "; ".join(off))
    if (razorpay_credentials() or ("",))[0].startswith("rzp_test_"):
        logger.warning("Razorpay is in test mode: donations are recorded, but no money moves.")
