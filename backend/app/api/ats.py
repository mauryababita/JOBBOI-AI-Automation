from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.auth import get_current_user
from app.database import get_db
from app.models.resume import Resume
from app.models.user import User
from app.services.ats_engine import ats_score_service
from app.services.resume_rescan import rescan_if_parser_changed

router = APIRouter(prefix="/ats", tags=["ats"])


@router.post("/analyze/{resume_id}")
def analyze_resume(
    resume_id: int,
    payload: dict | None = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    resume = db.query(Resume).filter(Resume.id == resume_id, Resume.user_id == user.id).first()
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")

    rescan_if_parser_changed(resume, db)
    body = payload or {}
    result = ats_score_service.analyze(
        resume.parsed_data or {},
        job_description=body.get("job_description"),
        target_role=body.get("target_role"),
    )
    if not body.get("job_description") and not body.get("target_role"):
        resume.ats_score = result["score"]
        db.commit()
    return {"success": True, "data": result, "message": "ATS analysis complete"}
