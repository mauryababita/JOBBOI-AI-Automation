# Task Backlog — JobBot AI (AutoJob Apply)

## Completed Baseline
- [x] FastAPI backend scaffold with JWT auth (`/api/auth/register`, `/api/auth/login`) and rate limiting (`slowapi`)
- [x] PDF resume upload, parser (`pypdf` / `PyMuPDF`), and 9-category ATS scoring engine
- [x] Job search, matching, skill-gap analysis, saved jobs, and cover letter generation endpoints
- [x] Social job posts search, classification, URL import/deduplication, feedback, and matching
- [x] Visible Chrome Selenium live-search launcher (`backend/app/services/selenium_live_search.py`) for 11 portals
- [x] Human-in-the-loop application state machine (`DISCOVERED` -> `APPLICATION_STARTED` -> `READY_TO_APPLY` -> `SUBMITTED`)
- [x] React + Vite + Tailwind dark UI shell and core pages (`AutoJobLoginPage`, `AutoJobDashboardPage`, `ResumePage`, `ResumeLibraryPage`, `JobsPage`, `SocialJobPostsPage`, `SavedJobsPage`, `SkillGapPage`, `AutoApplyPage`)
- [x] Initial pytest coverage (`backend/tests/test_auth.py`, `backend/tests/test_social_posts.py`)

## Active & Pending Tasks (GSD / Ralph Loop Queue)
- [x] **Fix cross-platform resume upload path**: Updated `backend/app/config.py` (`resolve_upload_dir`) and `backend/app/api/resumes.py` to use `UPLOAD_DIR`, sanitize filename (`Path(file.filename).name`), reject empty files, and enforce `max_upload_size_mb` (413)
- [x] **Verify & expand backend pytest suite**: Added `backend/tests/test_core_flows.py` covering resume upload/delete/ATS, jobs search/save/unsave, cover letters, application state transitions (`review` before `submit`), and follow-ups (`5 passed` in `pytest`)
- [x] **Replace frontend PlaceholderPage routes**:
  - [x] Implemented `/cover-letters` (`CoverLettersPage.jsx`) wired to `GET /api/cover-letters`
  - [x] Implemented `/follow-ups` (`FollowUpsPage.jsx`) wired to `GET/POST /api/followups` (plus fixed user ownership & ISO `reminder_date` parsing in `backend/app/api/followups.py`)
  - [x] Implemented `/versions` (`ResumeVersionsPage.jsx`) wired to `GET /api/resumes` for ATS & skill diff comparison
  - [x] Implemented `/settings` (`SettingsPage.jsx`) for safe automation preferences and `/health` connectivity check
- [ ] **Wire TopBar global search**: Connect the search input in `frontend/src/App.jsx` `TopBar` to navigate/filter `/jobs` instead of static placeholder text
- [ ] **Database migrations**: Initialize Alembic in `backend/` so schema changes are versioned beyond `Base.metadata.create_all`
- [ ] **Clean up git working tree**: Review current uncommitted edits across `backend/` and `frontend/`, verify tests + `npm run build`, and commit cleanly
