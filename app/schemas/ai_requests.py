"""What the public may send to the automatic check and the writing tool.

app/schemas/ai.py is sealed by checksum for the evaluation records, so the limits for requests are added here.
"""
from typing import Any, Dict, List, Optional

from pydantic import ConfigDict, Field

from app.schemas.ai import CostBenchmarkRequest, StoryEnhanceRequest, VerificationPreCheckRequest
from app.schemas.campaign import MAX_DOCUMENTS, MAX_TEXT
from app.schemas.money import Rupees

MAX_NOTES = 5_000


class CheckRequest(VerificationPreCheckRequest):
    model_config = ConfigDict(str_max_length=MAX_TEXT)

    goal_amount: Rupees
    documents: Optional[List[Dict[str, Any]]] = Field(None, max_length=MAX_DOCUMENTS)


class WritingRequest(StoryEnhanceRequest):
    model_config = ConfigDict(str_max_length=MAX_NOTES)

    goal_amount: Rupees


class BenchmarkRequest(CostBenchmarkRequest):
    model_config = ConfigDict(str_max_length=MAX_NOTES)

    requested_amount: Rupees
