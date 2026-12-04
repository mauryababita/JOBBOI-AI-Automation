# Product Requirements Document (PRD) — JobBot AI (AutoJob Apply)

> **Note:** Created as `prd.md` (standard Markdown for `prd.cd` request) at the repository root.

## 1. Product Vision

**JobBot AI** (branded in the UI as **AutoJob Apply — Automation OS**) is an AI-assisted job search, resume optimization, and application tracking platform built for candidates (especially early-career/fresher and mid-level developers in India and remote markets) to centralize resume scoring, job discovery, skill-gap analysis, social hiring post triage, and human-in-the-loop application workflows.

## 2. Target Users & Problem Statement

- **Job Seekers / Freshers:** Struggle with ATS rejections, scattered job boards, noisy social media hiring posts (LinkedIn/X/Reddit/Telegram), and manual application tracking.
- **Core Need:** One workspace to upload a resume, receive actionable ATS feedback, match skills against job descriptions, save opportunities, draft tailored cover letters, launch visible live portal searches safely, and track applications with strict human-in-the-loop safeguards.

## 3. Core Functional Requirements

### 3.1 Authentication & User Profile (`/api/auth`)
- Register (`POST /api/auth/register`) and log in (`POST /api/auth/login`) using email + password.
- JWT bearer authentication persisted on the client (`localStorage` key `jobbot-auth`), automatically cleared on `401` (`jobbot:unauthorized` event).

### 3.2 Resume Parsing, Versioning & ATS Scoring (`/api/resumes`, `/api/ats`)
- Upload PDF resumes (`POST /api/resumes/upload`), extract text (`pypdf` / `PyMuPDF`), and structure candidate profile JSON (contact, summary, skills, technical skills, education, experience, projects, certifications).
- Score resumes across 9 weighted ATS categories totaling 100 points:
  - Contact Information (10), Resume Sections (10), Keyword Coverage (25), Action Verbs (10), Quantified Achievements (15), Formatting (10), Experience Relevance (10), Resume Length (5), Skills Clarity (5).
- Surface strengths, issues, recommendations, and structured improvements.
- Manage saved resumes (`GET /api/resumes`, `GET /api/resumes/{id}`, `DELETE /api/resumes/{id}`).

### 3.3 Job Discovery & Live Portal Search (`/api/jobs`)
- Search normalized demo/local job listings (`POST /api/jobs/search`) ranked by resume match score.
- Analyze arbitrary job descriptions (`POST /api/jobs/analyze-description`), compute match/skill-gap (`POST /api/jobs/{id}/match`), generate cover letters (`POST /api/jobs/{id}/cover-letter`), and save/unsave jobs (`POST/DELETE /api/jobs/{id}/save`).
- **Live Portal Search via Selenium (`POST /api/jobs/live-search`, `POST /api/jobs/live-search/close`):** Open user-selected job portals (Naukri, LinkedIn, Indeed, Glassdoor, TimesJobs, Shine.com, Foundit, Internshala, WorkIndia, Job Hai, Apna) in a visible user-controlled Chrome profile (`%LOCALAPPDATA%\JobBotAI\SeleniumProfiles\<user_id>`) without scraping or collecting portal passwords.

### 3.4 Social Job Posts Intelligence (`/api/social-posts`)
- Search and filter social hiring posts (`POST /api/social-posts/search`, `GET /api/social-posts`, `GET /api/social-posts/filters`).
- Classify post text (`POST /api/social-posts/classify`) and import/deduplicate posts by URL (`POST /api/social-posts/import-url`).
- Match against latest resume (`POST /api/social-posts/{id}/match-resume`), save (`POST /api/social-posts/{id}/save`), record user feedback (`POST /api/social-posts/{id}/feedback`), and generate cover letters (`POST /api/social-posts/{id}/cover-letter`).

### 3.5 Human-in-the-Loop Application Pipeline (`/api/applications`, `/api/followups`, `/api/analytics`)
- Track applications through explicit states: `DISCOVERED` -> `APPLICATION_STARTED` (`NEEDS_USER_ACTION`) -> `READY_TO_APPLY` -> `SUBMITTED`.
- Enforce mandatory review before submission (`POST /{id}/review` required before `POST /{id}/submit`).
- Schedule follow-ups (`/api/followups`), list generated cover letters (`/api/cover-letters`), and view pipeline analytics (`/api/analytics`).

## 4. Explicit Non-Goals & Safety Boundaries

- **No silent scraping or credential harvesting:** Live Selenium search opens portal search URLs in the user's visible browser; users log in directly.
- **No CAPTCHA/MFA bypassing or blind auto-submission:** Automation must stop before submission when CAPTCHA, MFA, or user review is required.
- **No unrequested bloat:** Keep external job adapters behind `backend/app/job_sources/base.py` without breaking demo mode.

## 5. Acceptance Criteria (Release Baseline)

1. `pytest` passes cleanly in `backend/` (including `test_auth.py` and `test_social_posts.py`).
2. `npm run build` succeeds cleanly in `frontend/`.
3. All API responses follow `{ "success": bool, "data": ..., "message": str }`.
4. All frontend placeholder routes (`/cover-letters`, `/follow-ups`, `/versions`, `/settings`) are either completed or clearly scoped in `task.md`.
