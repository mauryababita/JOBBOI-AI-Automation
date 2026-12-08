from pathlib import Path

import fitz
from fastapi.testclient import TestClient

from app.config import UPLOAD_DIR, get_settings
from app.main import app

client = TestClient(app)


def _auth_headers(email: str) -> dict[str, str]:
    response = client.post(
        "/api/auth/register",
        json={
            "name": "Test Candidate",
            "email": email,
            "password": "securepassword",
            "phone": "+919876543210",
            "location": "Bengaluru",
        },
    )
    assert response.status_code == 200, response.text
    token = response.json()["data"]["token"]
    return {"Authorization": f"Bearer {token}"}


def _build_sample_pdf_bytes() -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(
        (72, 72),
        (
            "Ayush Kumar\n"
            "ayush@example.com | +91 9876543210 | Bengaluru\n"
            "Summary\n"
            "Built FastAPI and React automation tools improving throughput by 35%.\n"
            "Skills\n"
            "Python, FastAPI, React, PostgreSQL, Docker, Git\n"
            "Experience\n"
            "Software Engineer at Acme Corp - Developed REST APIs and reduced latency by 40%.\n"
            "Education\n"
            "B.Tech Computer Science\n"
        ),
    )
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def test_resume_upload_sanitized_path_size_limit_and_ats(monkeypatch):
    headers = _auth_headers("resume@example.com")

    bad_type = client.post(
        "/api/resumes/upload",
        headers=headers,
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert bad_type.status_code == 400

    settings = get_settings()
    monkeypatch.setattr(settings, "max_upload_size_mb", 0)
    oversized = client.post(
        "/api/resumes/upload",
        headers=headers,
        files={"file": ("big.pdf", b"%PDF-1.4\ncontent", "application/pdf")},
    )
    assert oversized.status_code == 413
    monkeypatch.undo()

    pdf_bytes = _build_sample_pdf_bytes()
    upload = client.post(
        "/api/resumes/upload",
        headers=headers,
        files={"file": ("../../nested/candidate_cv.pdf", pdf_bytes, "application/pdf")},
    )
    assert upload.status_code == 200, upload.text
    resume = upload.json()["data"]["resume"]
    assert resume["file_name"] == "candidate_cv.pdf"
    stored_path = Path(resume["file_path"])
    assert stored_path.parent == UPLOAD_DIR
    assert stored_path.exists()

    ats = client.post(f"/api/ats/analyze/{resume['id']}", headers=headers)
    assert ats.status_code == 200, ats.text
    ats_data = ats.json()["data"]
    assert 0 <= ats_data["score"] <= 100
    assert "Keyword Coverage" in ats_data["categories"]

    deleted = client.delete(f"/api/resumes/{resume['id']}", headers=headers)
    assert deleted.status_code == 200
    assert not stored_path.exists()


def test_jobs_search_save_cover_letter_and_application_flow():
    headers = _auth_headers("jobsflow@example.com")

    search = client.post("/api/jobs/search?query=Python&location=Bengaluru", headers=headers)
    assert search.status_code == 200, search.text
    jobs = search.json()["data"]["jobs"]
    assert jobs
    job_id = jobs[0]["id"]

    save = client.post(f"/api/jobs/{job_id}/save", headers=headers)
    assert save.status_code == 200, save.text
    assert save.json()["data"]["saved"] is True

    saved_list = client.get("/api/jobs/saved", headers=headers)
    assert saved_list.status_code == 200
    assert any(item["job"]["id"] == job_id for item in saved_list.json()["data"]["saved_jobs"])

    cover_letter = client.post(f"/api/jobs/{job_id}/cover-letter", headers=headers)
    assert cover_letter.status_code == 200, cover_letter.text
    letters = client.get("/api/cover-letters", headers=headers)
    assert letters.status_code == 200
    assert any(item["job_id"] == job_id for item in letters.json()["data"]["cover_letters"])

    created_app = client.post("/api/applications", headers=headers, json={"job_id": job_id})
    assert created_app.status_code == 200, created_app.text
    app_id = created_app.json()["data"]["application"]["id"]
    assert created_app.json()["data"]["application"]["status"] == "DISCOVERED"

    started = client.post(f"/api/applications/{app_id}/start", headers=headers)
    assert started.status_code == 200
    assert started.json()["data"]["application"]["status"] == "APPLICATION_STARTED"
    assert started.json()["data"]["application"]["automation_status"] == "NEEDS_USER_ACTION"

    blocked_submit = client.post(f"/api/applications/{app_id}/submit", headers=headers)
    assert blocked_submit.status_code == 400

    reviewed = client.post(f"/api/applications/{app_id}/review", headers=headers)
    assert reviewed.status_code == 200
    assert reviewed.json()["data"]["application"]["status"] == "READY_TO_APPLY"

    submitted = client.post(f"/api/applications/{app_id}/submit", headers=headers)
    assert submitted.status_code == 200
    assert submitted.json()["data"]["application"]["status"] == "SUBMITTED"

    followup = client.post(
        "/api/followups",
        headers=headers,
        json={
            "application_id": app_id,
            "reminder_date": "2026-12-10T10:00:00Z",
            "notes": "Follow up with hiring manager",
        },
    )
    assert followup.status_code == 200, followup.text
    listed_followups = client.get("/api/followups", headers=headers)
    assert listed_followups.status_code == 200
    assert len(listed_followups.json()["data"]["followups"]) == 1

    unsave = client.delete(f"/api/jobs/{job_id}/save", headers=headers)
    assert unsave.status_code == 200
    assert unsave.json()["data"]["saved"] is False


def test_live_search_returns_browser_tabs_when_selenium_unavailable(monkeypatch):
    from app.services import selenium_live_search

    headers = _auth_headers("livesearch@example.com")

    def _no_driver(_user_id):
        raise RuntimeError("No local desktop Chrome in cloud container")

    monkeypatch.setattr(selenium_live_search, "_get_driver", _no_driver)

    response = client.post(
        "/api/jobs/live-search",
        headers=headers,
        json={"query": "Python Developer", "location": "Bengaluru", "platforms": ["LinkedIn", "Naukri"]},
    )
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["mode"] == "browser_tabs"
    assert len(data["opened"]) == 2
    assert data["opened"][0]["platform"] == "LinkedIn"


def test_job_search_strictly_filters_by_role_even_with_resume():
    headers = _auth_headers("rolefilter@example.com")
    pdf_bytes = _build_sample_pdf_bytes()
    upload = client.post(
        "/api/resumes/upload",
        headers=headers,
        files={"file": ("cv.pdf", pdf_bytes, "application/pdf")},
    )
    assert upload.status_code == 200

    java_search = client.post("/api/jobs/search?query=Java&location=Bengaluru", headers=headers)
    assert java_search.status_code == 200
    java_jobs = java_search.json()["data"]["jobs"]
    assert java_jobs
    assert all("java" in (job["title"] + " " + job["description"]).lower() for job in java_jobs)
    assert not any("data analyst" in job["title"].lower() for job in java_jobs)

    analyst_search = client.post("/api/jobs/search?query=Data%20Analyst&location=Bengaluru", headers=headers)
    assert analyst_search.status_code == 200
    analyst_jobs = analyst_search.json()["data"]["jobs"]
    assert len(analyst_jobs) == 1
    assert analyst_jobs[0]["title"] == "Data Analyst"


def test_live_public_job_feeds_filter_by_role(monkeypatch):
    from app.job_sources import live_feeds

    headers = _auth_headers("livefeeds@example.com")

    def fake_fetch_json(url: str, timeout: float = 6.0):
        if "remotive.com" in url:
            return {
                "jobs": [
                    {
                        "id": 9001,
                        "title": "Senior React Engineer",
                        "company_name": "RemoteCo",
                        "candidate_required_location": "Worldwide",
                        "job_type": "full_time",
                        "salary": "$90k",
                        "tags": ["react", "typescript"],
                        "description": "<p>Build React apps</p>",
                        "url": "https://remotive.com/remote-jobs/react-9001",
                        "publication_date": "2026-12-01T10:00:00",
                    },
                    {
                        "id": 9002,
                        "title": "Account Executive",
                        "company_name": "SalesCo",
                        "candidate_required_location": "Worldwide",
                        "job_type": "full_time",
                        "tags": ["sales"],
                        "description": "<p>B2B sales</p>",
                        "url": "https://remotive.com/remote-jobs/sales-9002",
                        "publication_date": "2026-12-01T10:00:00",
                    },
                ]
            }
        if "arbeitnow.com" in url:
            return {"data": []}
        return {"jobs": []}

    monkeypatch.setattr(live_feeds, "_fetch_json", fake_fetch_json)

    res = client.post("/api/jobs/search?query=React&location=Bengaluru", headers=headers)
    assert res.status_code == 200, res.text
    jobs = res.json()["data"]["jobs"]
    assert len(jobs) == 1
    assert jobs[0]["source"] == "Remotive"
    assert jobs[0]["title"] == "Senior React Engineer"


def test_google_ats_engine_accuracy_and_jd_match():
    from app.services.ats_engine import ats_score_service
    from app.services.resume_parser import resume_parser_service

    weak_resume = resume_parser_service.build_structured_resume(
        "John Doe\njohn@example.com | +91 9876543210 | 2024\n"
        "Responsible for worked on Python scripts.\n"
    )
    assert "AI" not in weak_resume["skills"]
    assert weak_resume["soft_skills"] == []
    weak_ats = ats_score_service.analyze(weak_resume)
    assert weak_ats["quantified_metrics_count"] == 0
    assert weak_ats["weak_phrases"]
    assert weak_ats["score"] < 55

    strong_resume = resume_parser_service.build_structured_resume(
        "Ayush Kumar\n"
        "ayush@example.com | +91 9876543210 | Bengaluru | linkedin.com/in/ayush | github.com/ayush\n"
        "Summary\n"
        "Backend engineer building scalable APIs with Python, FastAPI, PostgreSQL, Docker, Redis.\n"
        "Skills\n"
        "Python, FastAPI, PostgreSQL, Docker, Redis, Git, REST API, React\n"
        "Experience\n"
        "Software Engineer | CloudNest | Jan 2024 - Dec 2025\n"
        "- Architected FastAPI microservices serving 50k+ daily requests and reduced latency by 42%.\n"
        "- Automated CI/CD pipelines saving 12 hours per week and improved deployment reliability by 30%.\n"
        "Projects\n"
        "JobBot AI: Built resume parser and ATS engine handling 10k+ profiles.\n"
        "Education\n"
        "B.Tech Computer Science\n"
        "Certifications\n"
        "AWS Cloud Practitioner\n"
    )
    strong_ats = ats_score_service.analyze(
        strong_resume,
        target_role="Backend Engineer",
        job_description="Looking for Python, FastAPI, PostgreSQL, Kubernetes, and Docker.",
    )
    assert strong_ats["quantified_metrics_count"] >= 4
    assert strong_ats["score"] > weak_ats["score"]
    assert strong_ats["target_match"] is not None
    assert "kubernetes" in [kw.lower() for kw in strong_ats["target_match"]["missing_keywords"]]
