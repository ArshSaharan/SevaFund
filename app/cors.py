"""Which other websites may call this API from a visitor's browser.

CORS_ALLOWED_ORIGINS lists them, separated by commas.  Unset means none, which is right when the site and the API share a
domain.  `python run.py` adds the local Angular server for development.
"""
from typing import List, Optional
from urllib.parse import urlsplit

_LOCAL_HOSTS = ("localhost", "127.0.0.1", "::1")


class InvalidCorsOrigin(RuntimeError):
    """Raised at start-up, so a mistake in the setting can't quietly open the API or break the site."""


def allowed_origins(setting: Optional[str]) -> List[str]:
    origins = []
    for value in (part.strip().rstrip("/") for part in (setting or "").split(",")):
        if not value:
            continue
        try:
            url = urlsplit(value)
            host, _ = url.hostname, url.port            # reading the port checks it
        except ValueError:
            host = None
        if not host or "*" in value or value.lower() != f"{url.scheme}://{url.netloc}".lower() or "@" in url.netloc:
            raise InvalidCorsOrigin(f"CORS_ALLOWED_ORIGINS: {value!r} is not an exact origin such as https://www.example.org. "
                                    "Wildcards are not accepted.")
        if url.scheme != "https" and not (url.scheme == "http" and host in _LOCAL_HOSTS):
            raise InvalidCorsOrigin(f"CORS_ALLOWED_ORIGINS: {value!r} must use https.")
        origins.append(value.lower())
    return origins
