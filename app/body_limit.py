"""Refuses requests that are too big before they fill the memory or the disk.

FastAPI reads the whole body before it looks at who is asking, so without this a stranger could send gigabytes.
"""
from fastapi import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

MB = 1024 * 1024
UPLOAD_PATH = "/api/documents/upload"
MAX_UPLOAD = 21 * MB            # one document of 20 MB, with the form around it
MAX_BODY = 2 * MB               # far more than the longest fundraiser
TOO_BIG = "That is too large to send."


class BodyLimit:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        limit = MAX_UPLOAD if scope["path"].rstrip("/") == UPLOAD_PATH else MAX_BODY
        declared = dict(scope["headers"]).get(b"content-length", b"")
        if declared.isdigit() and int(declared) > limit:
            return await JSONResponse({"detail": TOO_BIG}, status_code=413)(scope, receive, send)
        seen = 0

        async def counted() -> Message:
            nonlocal seen
            message = await receive()
            seen += len(message.get("body", b""))
            if seen > limit:                                # sent without saying how long it would be
                raise HTTPException(status_code=413, detail=TOO_BIG)
            return message

        await self.app(scope, counted, send)
