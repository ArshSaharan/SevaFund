"""Keeps personal details out of uvicorn's access log.

The log keeps each request's address, and addresses can hold what a moderator searched for (a name, a phone number, a PAN) or
the reference that opens a donor's receipt.  Which route was called, with which paging and filters, stays readable.

Only uvicorn's own log passes through here.  A proxy in front writes its own: see docs/production_deployment.md.
"""
import logging
import re

HIDDEN = "[hidden]"
# Everything else in a query is hidden, so a new parameter is private until it is listed here.
_HARMLESS = {"page", "limit", "category", "status", "sort_by", "min_score", "campaign_id", "min_risk"}
_NAMES = _HARMLESS | {"search"}
_RECEIPT = re.compile(r"(/donations/)(?!(?:create-order|webhook)$)[^/]+$")


def without_personal_details(address: str) -> str:
    path, _, query = address.partition("?")
    path = _RECEIPT.sub(rf"\1{HIDDEN}", path)
    if not query:
        return path
    shown = []
    for pair in query.split("&"):
        name = pair.partition("=")[0]
        shown.append(pair if name in _HARMLESS else f"{name}={HIDDEN}" if name in _NAMES else HIDDEN)
    return f"{path}?{'&'.join(shown)}"


class _Private(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple) and len(record.args) == 5:       # client, method, address, HTTP version, status
            client, method, address, *rest = record.args
            record.args = (client, method, without_personal_details(str(address)), *rest)
        return True


def protect_access_log() -> None:
    """uvicorn has set up its loggers by the time it imports the application."""
    log = logging.getLogger("uvicorn.access")
    if not any(isinstance(f, _Private) for f in log.filters):
        log.addFilter(_Private())
