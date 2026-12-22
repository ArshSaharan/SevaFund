"""What the public may send to the automatic check and the writing tool.

app/schemas/ai.py is sealed by checksum for the evaluation records, so the limits for requests are added here.
"""
from app.schemas.ai import CostBenchmarkRequest, StoryEnhanceRequest, VerificationPreCheckRequest
from app.schemas.money import Rupees


class CheckRequest(VerificationPreCheckRequest):
    goal_amount: Rupees


class WritingRequest(StoryEnhanceRequest):
    goal_amount: Rupees


class BenchmarkRequest(CostBenchmarkRequest):
    requested_amount: Rupees
