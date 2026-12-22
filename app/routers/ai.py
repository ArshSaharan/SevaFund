from fastapi import APIRouter, Depends, Request
from app.schemas.ai import (
    VerificationResult,
    StoryEnhanceResponse,
    BenchmarkComparison
)
from app.schemas.ai_requests import BenchmarkRequest, CheckRequest, WritingRequest
from app.services import rate_limit
from app.services.ai_verifier import ai_verifier
from app.services.ai_assistant import ai_assistant
from app.services.auth_dependencies import get_current_user_optional
from app.services.fraud_detector import analyze_cost_benchmark
from app.services.document_access import own_documents

router = APIRouter(prefix="/ai", tags=["AI Verification & Trust Intelligence"])

@router.post("/verify-request", response_model=VerificationResult)
async def verify_request(req: CheckRequest, request: Request, current_user=Depends(get_current_user_optional)):
    """
    Independent AI Verification endpoint.
    Assesses authenticity, fraud indicators, US procedure cost benchmarks,
    and missing evidence before or during campaign submission.
    """
    location = f"{req.city or ''}, {req.state or ''}".strip(", ")
    docs = own_documents(req.documents, current_user)
    rate_limit.CHECKS.use(*rate_limit.person(current_user, request))
    
    result = await ai_verifier.verify_campaign_request(
        title=req.title,
        category=req.category,
        story=req.story,
        goal_amount=req.goal_amount,
        beneficiary_name=req.beneficiary_name,
        beneficiary_type=req.beneficiary_type,
        location=location,
        proof_documents=docs
    )
    return result

@router.post("/enhance-story", response_model=StoryEnhanceResponse)
async def enhance_story(req: WritingRequest, request: Request, current_user=Depends(get_current_user_optional)):
    """
    AI Story Assistant: Transforms organizer rough notes into an authentic,
    transparent 4-part fundraising pitch complete with itemized budget and trust tips.
    """
    rate_limit.WRITING.use(*rate_limit.person(current_user, request))
    return await ai_assistant.enhance_campaign_story(
        category=req.category,
        goal_amount=req.goal_amount,
        rough_notes=req.rough_notes,
        beneficiary_name=req.beneficiary_name,
        target_audience=req.target_audience
    )

@router.post("/benchmark-cost")
def check_cost_benchmark(req: BenchmarkRequest):
    """
    Validates a requested dollar amount against standard US national cost benchmarks
    for medical surgeries, cancer treatments, funeral arrangements, tuition, and pet care.
    """
    benchmark = analyze_cost_benchmark(req.category, req.description, req.requested_amount)
    if not benchmark:
        return {
            "category": req.category,
            "requested_amount": req.requested_amount,
            "benchmark_status": "UNCATALOGED",
            "insight": f"No specific standardized US benchmark table entry found for '{req.description}'. General plausibility rules apply."
        }
    return benchmark
