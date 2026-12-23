from __future__ import annotations

from collections import defaultdict
import time
import uuid
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status

from app.core.config import get_settings
from app.core.security import get_current_user
from app.db.models import User
from app.schemas.all import ComplaintRequest, ComplaintResponse
from app.services.email_service import is_smtp_configured, send_complaint_emails

router = APIRouter(prefix="/api/support", tags=["support"])
settings = get_settings()

CATEGORY_LABELS: dict[str, str] = {
    "bug_report": "Bug Report",
    "account_issue": "Account & Login Issue",
    "ai_accuracy": "AI / Ayurvedic Output Feedback",
    "privacy_security": "Privacy & Security",
    "billing": "Billing & Cost Estimator",
    "general_feedback": "General Feedback / Complaint",
}

# Max 5 complaints per hour per user
_user_complaints: dict[str, list[float]] = defaultdict(list)


def _check_user_rate_limit(user_id: str) -> None:
    now = time.monotonic()
    window = [t for t in _user_complaints[user_id] if (now - t) < 3600.0]
    _user_complaints[user_id] = window
    if len(window) >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many support submissions. Please try again later.",
        )
    window.append(now)


@router.post("/complaint", response_model=ComplaintResponse)
async def submit_complaint(
    payload: ComplaintRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
):
    if not current_user.email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your account does not have an email address on file.",
        )

    if settings.app_env != "development" and not is_smtp_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Support email service is temporarily unavailable.",
        )

    _check_user_rate_limit(current_user.id)

    ticket_id = f"SNJ-{uuid.uuid4().hex[:8].upper()}"
    category_label = CATEGORY_LABELS[payload.category]

    background_tasks.add_task(
        send_complaint_emails,
        user_email=current_user.email,
        user_name=current_user.name,
        category_label=category_label,
        description=payload.description.strip(),
        ticket_id=ticket_id,
    )

    return ComplaintResponse(
        ticket_id=ticket_id,
        message=f"Support ticket {ticket_id} submitted. A confirmation email has been sent to your account.",
    )
