import logging
from typing import Dict, Any, List, Optional
import httpx
import json

from app.config import settings
from app.schemas.ai import StoryEnhanceResponse
from app.services.fraud_detector import format_inr

logger = logging.getLogger("ai_assistant")

class AIAssistantService:
    def __init__(self):
        self.api_key = settings.GEMINI_API_KEY
        self.model = settings.GEMINI_MODEL

    async def enhance_campaign_story(
        self,
        category: str,
        goal_amount: float,
        rough_notes: str,
        beneficiary_name: Optional[str] = None,
        target_audience: Optional[str] = "Community & Friends"
    ) -> StoryEnhanceResponse:
        """
        Turns rough notes into a plain first draft. It adds no facts: gaps are left as [bracketed blanks].
        """
        if self.api_key:
            try:
                llm_response = await self._enhance_with_gemini(
                    category=category,
                    goal_amount=goal_amount,
                    rough_notes=rough_notes,
                    beneficiary_name=beneficiary_name,
                    target_audience=target_audience
                )
                if llm_response:
                    return llm_response
            except Exception as e:
                logger.warning("Gemini API story enhancer failed, using the local template: %s", type(e).__name__)

        # Local template
        return self._enhance_with_local_templates(
            category=category,
            goal_amount=goal_amount,
            rough_notes=rough_notes,
            beneficiary_name=beneficiary_name
        )

    def _enhance_with_local_templates(
        self,
        category: str,
        goal_amount: float,
        rough_notes: str,
        beneficiary_name: Optional[str]
    ) -> StoryEnhanceResponse:
        # The draft is published under the organiser's name, so it holds only what they told us.
        # Anything they have not said yet is a [bracketed blank], never a guess.
        name = (beneficiary_name or "").strip() or "[full name]"
        formatted_goal = format_inr(goal_amount)
        notes = rough_notes.strip() or "[What happened, and when]"

        if category.upper() in ("MEDICAL", "EMERGENCY"):
            cost_lines = ["Hospital stay and procedures", "Medicines and tests", "Travel and care after discharge"]
        else:
            cost_lines = ["[first cost]", "[second cost]", "[any other cost]"]
        costs = "\n".join(f"- ₹[amount]: {item}" for item in cost_lines)

        structured_story = f"""I am raising {formatted_goal} for {name}.

{notes}

The treatment so far: [what has been done, and at which hospital]. The doctor is [doctor's name and department]. Next, they need [the treatment planned, and when].

The money is for:
{costs}

So far we have paid [amount] ourselves. [Insurance or a government scheme] covers [amount, or "nothing"]."""

        return StoryEnhanceResponse(
            suggested_title=f"{category.capitalize()} costs for {name}",
            suggested_subtitle=f"Raising {formatted_goal} for {name}.",
            structured_story=structured_story,
            # Lines to fill in from the estimate; 0 means the organiser has not given an amount yet.
            recommended_itemized_breakdown=[
                {"item": item, "estimated_amount": 0.0, "currency": "INR"} for item in cost_lines
            ],
            transparency_tips=[
                "Upload the hospital's written estimate, with the patient's name and UHID on it.",
                "Copy the costs from the estimate. Do not round them up.",
                "Ask for payouts to go to the hospital's bank account if you can.",
            ],
            suggested_tags=[category.lower()],
        )

    async def _enhance_with_gemini(
        self,
        category: str,
        goal_amount: float,
        rough_notes: str,
        beneficiary_name: Optional[str],
        target_audience: Optional[str]
    ) -> Optional[StoryEnhanceResponse]:
        formatted_goal = format_inr(goal_amount)
        prompt = f"""
You help people in India write down why they are raising money. Turn the organiser's notes into a clear first draft
that they will check and correct. It is published under their name and strangers decide from it whether to give money,
so accuracy matters more than persuasion.

DETAILS:
- Category: {category}
- Goal amount: {formatted_goal}
- Who it is for: {beneficiary_name or 'not given'}
- Organiser's notes:
{rough_notes}

RULES:
1. Use only facts in the details and notes. Never invent or assume a diagnosis, hospital, doctor, date, cost, amount
   already spent, family situation or feeling. Where a donor would want a fact that is missing, leave a blank in
   square brackets that says what goes there, for example [doctor's name].
2. Write in the first person, in short plain sentences, the way a person would tell a neighbour. Plain text only: no
   markdown, headings, emojis, exclamation marks, slogans, prayers or pleas to share.
3. Do not say that anything is verified, urgent, transparent or guaranteed, or that every rupee goes anywhere.
4. List the costs one per line as "- ₹2,50,000: ICU stay", using only amounts in the notes. If there are none, write
   "- ₹[amount]: [item]". Put only amounts from the notes in recommended_itemized_breakdown; otherwise leave it empty.
5. The title says who, what for and where, in under 80 characters.
6. Give 3 short tips about papers that would support this fundraiser, and up to 4 search tags.

Respond ONLY with valid JSON in this format:
{{
  "suggested_title": "string",
  "suggested_subtitle": "string",
  "structured_story": "plain text",
  "recommended_itemized_breakdown": [
    {{"item": "string", "estimated_amount": float, "currency": "INR"}}
  ],
  "transparency_tips": ["string", "string", "string"],
  "suggested_tags": ["string", "string"]
}}
"""
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"
        headers = {"Content-Type": "application/json"}
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"}
        }

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text)
                return StoryEnhanceResponse(**parsed)
        return None

ai_assistant = AIAssistantService()
