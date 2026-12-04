from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.auth import get_current_user
from app.database import get_db
from app.models.application import Application
from app.models.followup import FollowUp
from app.models.user import User

router = APIRouter(prefix="/followups", tags=["followups"])


def serialize_followup(follow_up: FollowUp, application: Application | None = None) -> dict:
    job = application.job if application else None
    return {
        "id": follow_up.id,
        "application_id": follow_up.application_id,
        "reminder_date": follow_up.reminder_date.isoformat() if follow_up.reminder_date else None,
        "status": follow_up.status,
        "notes": follow_up.notes,
        "created_at": follow_up.created_at.isoformat() if follow_up.created_at else None,
        "job": {
            "id": job.id,
            "title": job.title,
            "company": job.company,
            "location": job.location,
        } if job else None,
    }


def _parse_reminder_date(raw_value) -> datetime:
    if isinstance(raw_value, datetime):
        return raw_value if raw_value.tzinfo else raw_value.replace(tzinfo=timezone.utc)
    if not raw_value:
        raise HTTPException(status_code=400, detail="reminder_date is required")
    try:
        parsed = datetime.fromisoformat(str(raw_value).replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid reminder_date ISO format") from exc
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


@router.post("")
def create_followup(payload: dict, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    application_id = payload.get("application_id")
    if not application_id:
        raise HTTPException(status_code=400, detail="application_id is required")

    application = (
        db.query(Application)
        .filter(Application.id == application_id, Application.user_id == user.id)
        .first()
    )
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")

    reminder_date = _parse_reminder_date(payload.get("reminder_date"))
    follow_up = FollowUp(
        application_id=application.id,
        reminder_date=reminder_date,
        status=str(payload.get("status") or "PENDING"),
        notes=payload.get("notes"),
    )
    db.add(follow_up)
    db.commit()
    db.refresh(follow_up)
    return {
        "success": True,
        "data": {"followup": serialize_followup(follow_up, application)},
        "message": "Follow-up created",
    }


@router.get("")
def list_followups(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = (
        db.query(FollowUp, Application)
        .join(Application, FollowUp.application_id == Application.id)
        .filter(Application.user_id == user.id)
        .order_by(FollowUp.reminder_date.asc())
        .all()
    )
    return {
        "success": True,
        "data": {"followups": [serialize_followup(follow_up, application) for follow_up, application in rows]},
        "message": "Follow-ups retrieved",
    }
