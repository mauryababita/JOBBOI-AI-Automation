from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.auth import get_current_user
from app.config import get_settings
from app.database import get_db
from app.job_sources.demo import demo_job_source
from app.job_sources.live_feeds import live_job_source
from app.models.cover_letter import CoverLetter
from app.models.job import Job
from app.models.resume import Resume
from app.models.saved_job import SavedJob
from app.models.user import User
from app.services.cover_letter import cover_letter_service
from app.services.job_matcher import job_matcher_service
from app.services.selenium_live_search import (
    PLATFORM_URLS,
    build_live_search_urls,
    close_live_search,
    open_live_searches,
)

router = APIRouter(prefix="/jobs", tags=["jobs"])


def serialize_job(job: Job, match: dict | None = None, saved: bool = False) -> dict:
    data = {
        "id": job.id,
        "source": job.source,
        "external_id": job.external_id,
        "title": job.title,
        "company": job.company,
        "location": job.location,
        "description": job.description,
        "salary": job.salary,
        "employment_type": job.employment_type,
        "experience_required": job.experience_required,
        "url": job.url,
        "posted_at": job.posted_at.isoformat() if job.posted_at else None,
        "saved": saved,
    }
    if match:
        data.update(match)
    return data


def latest_resume(db: Session, user_id: int) -> Resume | None:
    return db.query(Resume).filter(Resume.user_id == user_id).order_by(Resume.created_at.desc()).first()


def parse_posted_at(value):
    if not value:
        return None
    if isinstance(value, datetime):
        return value
    try:
        return datetime.fromisoformat(str(value))
    except ValueError:
        return None


@router.post("/search")
def search_jobs(query: str, location: str | None = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    resume = latest_resume(db, user.id)
    candidate_profile = resume.parsed_data if resume and resume.parsed_data else {}
    search_location = location or candidate_profile.get("location") or None
    jobs = select_jobs_for_search(query=query or "", location=search_location, candidate_profile=candidate_profile)
    normalized = [demo_job_source.normalize_job(job) for job in jobs]
    external_ids = {item["external_id"] for item in normalized if item.get("external_id")}
    existing_jobs = (
        db.query(Job).filter(Job.external_id.in_(external_ids)).all()
        if external_ids else []
    )
    existing_by_key = {(job.source, job.external_id): job for job in existing_jobs}
    persisted = []
    for item in normalized:
        item["posted_at"] = parse_posted_at(item.get("posted_at"))
        key = (item["source"], item["external_id"])
        existing = existing_by_key.get(key)
        if not existing:
            existing = Job(**item)
            db.add(existing)
            existing_by_key[key] = existing
        else:
            for field_name, value in item.items():
                setattr(existing, field_name, value)
        persisted.append(existing)

    db.flush()

    saved_job_ids = {
        item.job_id
        for item in db.query(SavedJob).filter(SavedJob.user_id == user.id).all()
    }
    response_jobs = []
    for job in persisted:
        match = job_matcher_service.analyze_match(candidate_profile, job.description or "") if candidate_profile else None
        response_jobs.append(serialize_job(job, match, saved=job.id in saved_job_ids))
    response_jobs.sort(key=lambda item: item.get("match_score", 0), reverse=True)
    db.commit()
    return {"success": True, "data": {"jobs": response_jobs}, "message": "Jobs retrieved"}


@router.post("/live-search")
def live_search(payload: dict, user: User = Depends(get_current_user)):
    query = str(payload.get("query") or "").strip()
    location = str(payload.get("location") or "India").strip()
    platforms = payload.get("platforms") or list(PLATFORM_URLS)
    try:
        targets = build_live_search_urls(query, location, platforms)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        opened = open_live_searches(user.id, query, location, platforms)
    except RuntimeError:
        return {
            "success": True,
            "data": {"opened": targets, "mode": "browser_tabs"},
            "message": "Cloud/container mode: open the live portal search links in your browser",
        }
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Selenium browser start nahi ho saka. Backend ko local mode me chalayein aur Google Chrome install rakhein. Details: {exc}",
        ) from exc
    return {
        "success": True,
        "data": {"opened": opened, "mode": "remote_selenium" if get_settings().selenium_remote_url.strip() else "selenium"},
        "message": "Live platform search pages opened in remote Selenium browser" if get_settings().selenium_remote_url.strip() else "Live platform search pages opened in Selenium browser",
    }


@router.post("/live-search/close")
def close_live_search_browser(user: User = Depends(get_current_user)):
    closed = close_live_search(user.id)
    return {
        "success": True,
        "data": {"closed": closed},
        "message": "Selenium browser closed" if closed else "No Selenium browser session was open",
    }


def select_jobs_for_search(query: str, location: str | None, candidate_profile: dict) -> list[dict]:
    cleaned_query = (query or "").strip()
    combined, live_ok = live_job_source.search_jobs_with_status(
        query=cleaned_query,
        location=location,
        candidate_profile=candidate_profile,
    )
    # The demo catalog is the local/offline fallback.  Without API credentials
    # (or when a live provider is temporarily unavailable), search must still
    # return usable results for the app and test environment.
    if not live_ok or not combined:
        combined = demo_job_source.search_jobs(query=cleaned_query, location=location)
    if not combined:
        return []
    query_tokens = demo_job_source._query_tokens(cleaned_query)
    title_matches = [
        job for job in combined
        if all(
            demo_job_source._contains_query_token(str(job.get("title", "")).lower(), token)
            for token in query_tokens
        )
    ]
    if title_matches:
        combined = title_matches
        # Keep every matching platform listing. The same role on LinkedIn,
        # Foundit, Naukri, Indeed, Internshala or WorkIndia is still useful.
    elif len(query_tokens) > 1:
            # If a provider does not use the complete phrase in its title,
            # retain only the strongest title-level role matches instead of
            # falling back to unrelated skill-description matches.
            scored_titles = [
                (
                    sum(
                        demo_job_source._contains_query_token(str(job.get("title", "")).lower(), token)
                        for token in query_tokens
                    ),
                    job,
                )
                for job in combined
            ]
            best_score = max((score for score, _ in scored_titles), default=0)
            if best_score:
                combined = [job for score, job in scored_titles if score == best_score]
    if not candidate_profile:
        return combined

    ranked = []
    for job in combined:
        match = job_matcher_service.analyze_match(candidate_profile, job.get("description") or "")
        matched_count = len(match.get("matched_skills") or [])
        partial_count = len(match.get("partial_skills") or [])
        ranked.append((match.get("match_score", 0), matched_count + partial_count, job))

    # If resume skills match one or more listings, show those relevant listings
    # first and keep unrelated results out of the resume-based result set.
    ranked.sort(key=lambda item: (item[1] > 0, item[0], item[1]), reverse=True)
    matched = [job for _, matched_count, job in ranked if matched_count > 0]
    return matched or [job for _, _, job in ranked]


@router.get("")
def list_jobs(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    jobs = db.query(Job).all()
    saved_job_ids = {
        item.job_id
        for item in db.query(SavedJob).filter(SavedJob.user_id == user.id).all()
    }
    return {"success": True, "data": {"jobs": [serialize_job(job, saved=job.id in saved_job_ids) for job in jobs]}, "message": "Jobs listed"}


@router.get("/saved")
def list_saved_jobs(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    saved_jobs = (
        db.query(SavedJob)
        .filter(SavedJob.user_id == user.id)
        .order_by(SavedJob.created_at.desc())
        .all()
    )
    return {
        "success": True,
        "data": {
            "saved_jobs": [
                {
                    "id": saved.id,
                    "created_at": saved.created_at.isoformat() if saved.created_at else None,
                    "job": serialize_job(saved.job, saved=True) if saved.job else None,
                }
                for saved in saved_jobs
            ]
        },
        "message": "Saved jobs listed",
    }


@router.get("/{job_id}")
def get_job(job_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return {"success": True, "data": {"job": serialize_job(job)}, "message": "Job found"}


@router.post("/analyze-description")
def analyze_description(payload: dict, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    job_description = payload.get("job_description") or ""
    if not job_description.strip():
        raise HTTPException(status_code=400, detail="Job description is required")
    resume = latest_resume(db, user.id)
    candidate_profile = payload.get("candidate_profile") or (resume.parsed_data if resume and resume.parsed_data else {})
    analysis = job_matcher_service.analyze_job_description(job_description, candidate_profile)
    match = job_matcher_service.analyze_match(candidate_profile, job_description)
    return {"success": True, "data": {"analysis": analysis, "match": match}, "message": "Job description analyzed"}


@router.post("/{job_id}/match")
def match_job(job_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    resume = latest_resume(db, user.id)
    candidate_profile = resume.parsed_data if resume and resume.parsed_data else {}
    result = job_matcher_service.analyze_match(candidate_profile, job.description or "")
    return {"success": True, "data": result, "message": "Match analysis complete"}


@router.post("/{job_id}/cover-letter")
def generate_cover_letter(job_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    resume = latest_resume(db, user.id)
    candidate_profile = resume.parsed_data if resume and resume.parsed_data else {"name": user.name}
    match = job_matcher_service.analyze_match(candidate_profile, job.description or "")
    content = cover_letter_service.generate(candidate_profile, job, match)
    cover_letter = CoverLetter(user_id=user.id, job_id=job.id, content=content)
    db.add(cover_letter)
    db.commit()
    db.refresh(cover_letter)
    return {"success": True, "data": {"id": cover_letter.id, "content": content}, "message": "Cover letter generated"}


@router.post("/{job_id}/save")
def save_job(job_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    existing = db.query(SavedJob).filter(SavedJob.user_id == user.id, SavedJob.job_id == job_id).first()
    if existing:
        return {"success": True, "data": {"saved": True}, "message": "Job already saved"}
    saved = SavedJob(user_id=user.id, job_id=job_id)
    db.add(saved)
    db.commit()
    return {"success": True, "data": {"saved": True}, "message": "Job saved"}


@router.delete("/{job_id}/save")
def remove_saved_job(job_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    saved = db.query(SavedJob).filter(SavedJob.user_id == user.id, SavedJob.job_id == job_id).first()
    if saved:
        db.delete(saved)
        db.commit()
    return {"success": True, "data": {"saved": False}, "message": "Job removed from saved list"}
