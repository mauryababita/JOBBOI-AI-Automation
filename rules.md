# Engineering Rules & Guardrails — JobBot AI

## 1. Safety & Compliance Rules (Non-Negotiable)

- **No CAPTCHA / MFA Bypass:** Automation flows must always stop and hand control to the user (`NEEDS_USER_ACTION`) when CAPTCHA, MFA, or login gates appear.
- **No Blind Auto-Submit:** `/api/applications/{id}/submit` must enforce prior review (`status == "READY_TO_APPLY"`).
- **No Portal Credential Collection or Scraping:** `selenium_live_search.py` opens normal portal search UIs in the user's local Chrome profile and must never harvest passwords or scrape portal DOMs in the background.
- **Secrets Hygiene:** Never commit `.env`, API keys (`OPENAI_API_KEY`), or production `JWT_SECRET` values. Keep `.env.example` sanitized.

## 2. Backend Rules (`backend/`)

- **Response Envelope:** All JSON endpoints return `{ "success": true|false, "data": { ... }, "message": "..." }` (HTTP errors use FastAPI `HTTPException` with clear `detail`).
- **Auth & Ownership:** Protected routes must depend on `get_current_user` and filter queries by `user_id == user.id`.
- **Upload Safety:** Validate file type (`.pdf` only for resumes) and respect `max_upload_size_mb`. Avoid hardcoded Unix-only paths like `/tmp/...` when cross-platform `UPLOAD_DIR` (`app.config.UPLOAD_DIR`) is available.
- **Modular Job Adapters:** New external job feeds must implement the adapter interface under `backend/app/job_sources/` rather than hardcoding fetch logic inside API routers.
- **Database Changes:** Keep SQLAlchemy models in `backend/app/models/` exported in `models/__init__.py`. Plan Alembic migrations before altering production schemas.

## 3. Frontend Rules (`frontend/`)

- **Single API Client:** All HTTP calls go through `frontend/src/services/api.js` (`apiRequest`), never raw scattered `fetch` calls.
- **Auth Error Handling:** Preserve the `401` -> `jobbot:unauthorized` listener pattern so expired tokens return cleanly to login.
- **No Unnecessary Dependencies (Ponytail YAGNI):** Reuse React, `react-router-dom`, `lucide-react`, `recharts`, and Tailwind classes before adding new npm packages.

## 4. Verification & Backpressure Commands

Before marking any task complete in `task.md`:
1. Backend tests (from `backend/`):
   ```powershell
   .\.venv\Scripts\python.exe -m pytest
   ```
2. Frontend production build (from `frontend/`):
   ```powershell
   npm run build
   ```
3. Inspect `git status` and diff to ensure no `.db` artifacts, logs (`.run-logs/`), or unintended files are committed.
