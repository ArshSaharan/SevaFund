"""What a refused request is told, without repeating what it sent."""
from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

# Limits from our own schemas, which the site turns into sentences (frontend/src/app/errors/api-error.ts).
_LIMITS = ("min_length", "max_length", "gt", "ge", "lt", "le")


async def validation_error(_: Request, error: RequestValidationError) -> JSONResponse:
    """FastAPI's own 422 answer includes the submitted value, which can be a password, a code or a hospital ID.  This one
    names the field and the rule only."""
    detail = []
    for issue in error.errors():
        entry = {"type": issue["type"], "loc": list(issue["loc"]), "msg": issue["msg"]}
        limits = {key: value for key, value in (issue.get("ctx") or {}).items() if key in _LIMITS}
        detail.append({**entry, "ctx": limits} if limits else entry)
    return JSONResponse(status_code=422, content={"detail": detail})
