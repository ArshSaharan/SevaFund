"""Who may open a fundraiser's page and the lists on it."""
from typing import Optional

from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.campaign import Campaign
from app.models.user import User
from app.services.auth_dependencies import MODERATOR_ROLES, get_current_user_optional

# A moderator approved these at some point.  Every other status, known or not, is not public.
PUBLIC_STATUSES = ("ACTIVE", "PAUSED", "COMPLETED")


def visible_campaign(campaign_id: int, current_user: Optional[User] = Depends(get_current_user_optional),
                     db: Session = Depends(get_db)) -> Campaign:
    """The fundraiser, if this person may see it.  Until it is approved that is its organiser and the moderators; anyone
    else gets the same answer as for one that doesn't exist, so numbers can't be tried to find out what is waiting."""
    campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
    if campaign and (campaign.status in PUBLIC_STATUSES or current_user and (
            campaign.creator_id == current_user.id or current_user.role in MODERATOR_ROLES)):
        return campaign
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
