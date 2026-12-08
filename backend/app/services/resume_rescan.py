from pathlib import Path

from sqlalchemy.orm import Session

from app.models.resume import Resume
from app.services.ats_engine import ats_score_service
from app.services.resume_parser import resume_parser_service


def rescan_if_parser_changed(resume: Resume, db: Session) -> bool:
    parsed = resume.parsed_data or {}
    if parsed.get("_parser_version") == resume_parser_service.PARSER_VERSION:
        return False

    source_file = Path(resume.file_path or "")
    if not source_file.is_file():
        return False

    try:
        refreshed = resume_parser_service.parse_file(str(source_file))
    except Exception:
        # Keep the last successful scan if a stored file is no longer readable.
        return False

    resume.parsed_data = refreshed
    resume.ats_score = ats_score_service.analyze(refreshed)["score"]
    db.add(resume)
    db.commit()
    return True
