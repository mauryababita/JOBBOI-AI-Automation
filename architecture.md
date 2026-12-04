# System Architecture — JobBot AI (AutoJob Apply)

![JobBot AI System Architecture](docs/system-architecture.svg)

## 1. End-to-End Request & Automation Flow

```mermaid
flowchart LR
    UI["React 18 + Vite UI (:5173)"] -->|"Bearer JWT + JSON"| API["FastAPI API (:8001)"]
    API --> AUTH["Auth & SlowAPI Rate Limiter"]
    API --> RES["Resume Parser + ATS Engine"]
    API --> JOB["Jobs & Social Posts Matchers"]
    API --> APP["Application State Machine"]
    API --> SEL["Selenium Live Search (Windows Local)"]
    RES --> UPL["Local Uploads (backend/uploads)"]
    AUTH --> DB["SQLite (Local) / PostgreSQL 16 (Docker)"]
    RES --> DB
    JOB --> DB
    APP --> DB
    SEL -->|"Visible Chrome Tabs"| PORTALS["11 External Job Portals"]
```

### Human-in-the-Loop Application Sequence

```mermaid
sequenceDiagram
    participant U as User (Browser UI)
    participant F as FastAPI (/api/applications)
    participant D as Database
    participant C as Local Chrome (Selenium)

    U->>F: POST /api/jobs/live-search
    F->>C: Open selected portal search tabs
    C-->>U: User logs in & handles CAPTCHA/MFA manually
    U->>F: POST /api/applications (DISCOVERED)
    U->>F: POST /api/applications/{id}/start
    F->>D: status = APPLICATION_STARTED, automation_status = NEEDS_USER_ACTION
    U->>F: POST /api/applications/{id}/review
    F->>D: status = READY_TO_APPLY
    U->>F: POST /api/applications/{id}/submit
    F->>D: status = SUBMITTED (blocked with 400 if not reviewed)
```

## 2. Backend Layer (`backend/app/`)

- **Entrypoint (`main.py`)**: FastAPI app, `init_db()`, `slowapi` rate limiter, CORS (`settings.cors_origins_list`), 9 routers under `/api`, `GET /health`, and Selenium cleanup on shutdown.
- **Configuration (`config.py`)**: `pydantic-settings` (`Settings`) + cross-platform `resolve_upload_dir()` (`backend/uploads` on Windows local runs, `/app/uploads` inside Docker).
- **Data Models (`models/`, 9 tables)**: `User`, `Resume`, `ResumeVersion`, `Job`, `SavedJob`, `SocialJobPost`, `Application`, `CoverLetter`, `FollowUp`.
- **Services (`services/`)**:
  - `resume_parser.py`: `pypdf` / `PyMuPDF` extraction and structured profile JSON.
  - `ats_engine.py`: 9-category 100-point deterministic ATS scoring (`score`, `categories`, `strengths`, `issues`, `recommendations`, `improvements`).
  - `job_matcher.py`: Resume-to-JD matching & skill-gap analysis.
  - `cover_letter.py`: OpenAI-backed drafting with built-in deterministic fallback.
  - `social_job_posts.py`: Classification, extraction, URL deduplication, and search for social posts.
  - `selenium_live_search.py`: Thread-safe (`_lock`) per-user Chrome driver (`_drivers[user_id]`) opening selected portal URLs in visible tabs; blocked inside Docker (`/.dockerenv`).

## 3. Frontend Layer (`frontend/src/`)

- **Layout Shell (`App.jsx`)**: `Sidebar` (`260px`) + sticky `TopBar` + `Routes` guarded by JWT state (`localStorage` `jobbot-auth`).
- **Active Pages (`pages/`)**: `AutoJobLoginPage`, `AuthPage`, `AutoJobDashboardPage`, `DashboardPage`, `ResumePage`, `ResumeLibraryPage`, `ResumeVersionsPage`, `JobsPage`, `SocialJobPostsPage`, `SavedJobsPage`, `SkillGapPage`, `AutoApplyPage`, `CoverLettersPage`, `FollowUpsPage`, `SettingsPage`.
- **API Client (`services/api.js`)**: Centralized `apiRequest` injecting Bearer tokens and triggering `jobbot:unauthorized` on HTTP `401`.

## 4. Runtime Modes

1. **Docker Compose (`run.ps1` / `docker-compose.yml`)**: Runs `postgres:16-alpine`, `redis:7-alpine`, `backend` (`8001:8000`), and `frontend` (`5173:5173`). Selenium desktop browser launch is disabled inside containers.
2. **Local Windows Mode (`run.ps1 -Local`)**: Runs `uvicorn` (`127.0.0.1:8001`) + Vite (`localhost:5173`) directly on Windows so Selenium opens visible Chrome profiles under `%LOCALAPPDATA%\JobBotAI\SeleniumProfiles`.
