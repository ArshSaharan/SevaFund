"""Runs the automatic check beside the server's main loop, so that other visitors don't wait for it.

The check reads its documents without pausing.  Inside the main loop, a slow one held up every page and every donation.
"""
import asyncio
import sys

import anyio.to_thread
from anyio import CapacityLimiter

from app.schemas.ai import VerificationResult
from app.services.ai_verifier import ai_verifier

# Threads of their own: the ones that FastAPI uses for the database must stay free.  Further checks wait for their turn.
AT_ONCE = CapacityLimiter(10)
# How long a busy thread may keep the others waiting.  Python's own 5 ms add up when several documents are read at once.
sys.setswitchinterval(0.0005)


async def run_check(**fundraiser) -> VerificationResult:
    def check() -> VerificationResult:
        return asyncio.run(ai_verifier.verify_campaign_request(**fundraiser))
    return await anyio.to_thread.run_sync(check, limiter=AT_ONCE)
