# Project Memory — JobBot AI (AutoJob Apply)

Persistent cross-session memory for **GSD** and **Ralph Loop** iterations.

## 1. Repository Snapshot (2026-12-03)

- **Workspace:** `c:\Users\acer\Documents\GitHub\JOBBOI-AI-Automation`
- **Stack:** FastAPI + SQLAlchemy 2.0 + Pydantic v2 + Selenium (`backend/`), React 18 + Vite + Tailwind + Recharts (`frontend/`), Docker Compose (PostgreSQL 16 + Redis 7).
- **Local Startup:** `.\run.ps1 -Local` (starts FastAPI on `http://127.0.0.1:8001` and Vite on `http://localhost:5173`; required on Windows for Selenium visible Chrome sessions).
- **Python Environment:** `backend\.venv\Scripts\python.exe` (Python 3.13).

## 2. Key Architectural Decisions & Gotchas

- **Selenium Live Search is Desktop-Only:** `selenium_live_search.py` checks `Path("/.dockerenv").exists()` and refuses to run inside Docker because Chrome must open in the user's Windows session using `%LOCALAPPDATA%\JobBotAI\SeleniumProfiles\<user_id>`.
- **Cross-Platform Uploads Resolved:** `backend/app/config.py` (`resolve_upload_dir()`) defaults `upload_dir` to `"uploads"` and resolves Unix-style `/tmp` / `/app/` defaults to `backend/uploads` on Windows (`os.name == "nt"`), while `backend/app/api/resumes.py` sanitizes filenames with `Path(file.filename).name`, prefixes a unique ID, and enforces `max_upload_size_mb`.
- **Follow-Ups User Ownership & Date Parsing:** `backend/app/api/followups.py` now parses ISO `reminder_date` strings into timezone-aware `datetime` objects, validates `application_id` ownership via `Application.user_id == user.id`, and joins `Application` when listing follow-ups.
- **ATS Response Shape:** `ATSScoreService.analyze()` returns `{"score", "categories", "strengths", "issues", "recommendations", "improvements"}` (key is `"categories"`, not `"category_scores"`).

## 3. Iteration Log

### 2026-12-03 — Initial Spec & Plugin Setup
- Created project baseline docs: `prd.md`, `architecture.md`, `rules.md`, `design.md`, `task.md`, `memory.md`.
- Set up Antigravity plugins: `gsd`, `ponytail`, `ralph-loop` locally in `~/.gemini/config/plugins/`, and surfaced `CodeRabbit` from the Antigravity Marketplace.

### 2026-12-03 — GSD / Ralph Loop Execution Wave 1 (Upload Fix, Pytest Expansion, UI Pages)
- Fixed cross-platform upload path and size/filename validation in `backend/app/config.py` and `backend/app/api/resumes.py`.
- Fixed user ownership, ISO `reminder_date` parsing, and serialization in `backend/app/api/followups.py`, plus added `job` summary in `backend/app/api/cover_letters.py`.
- Added `backend/tests/test_core_flows.py` covering resume upload/ATS/delete, job search/save/unsave, cover letters, application `review`-before-`submit` enforcement, and follow-ups.
- Replaced all 4 `PlaceholderPage` routes in `frontend/src/App.jsx` with `CoverLettersPage.jsx`, `FollowUpsPage.jsx`, `ResumeVersionsPage.jsx`, and `SettingsPage.jsx` backed by `frontend/src/services/api.js`.
- **Verification:** `backend\.venv\Scripts\python.exe -m pytest` -> `5 passed` (2.84s); `frontend\npm.cmd run build` -> Vite production build succeeded (5.54s).
- **Next Recommended Task:** Wire `TopBar` global search in `frontend/src/App.jsx` to `/jobs` filtering, or initialize Alembic migrations in `backend/`.
