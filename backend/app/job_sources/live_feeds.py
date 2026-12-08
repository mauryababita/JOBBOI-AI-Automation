from __future__ import annotations

import hashlib
import html
import json
import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from app.config import get_settings
from app.job_sources.base import JobSourceAdapter
from app.job_sources.demo import demo_job_source

USER_AGENT = "Mozilla/5.0 (compatible; JobBotAI/1.0)"


def _strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    text = re.sub(r"<[^>]+>", " ", html.unescape(str(raw)))
    return re.sub(r"\s+", " ", text).strip()


def _iso_from_timestamp(value) -> str:
    if value is None or value == "":
        return ""
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value, tz=timezone.utc).isoformat()
    return str(value)


def _fetch_json(url: str, timeout: float = 6.0) -> dict:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _normalize_employment_type(raw: str | None) -> str:
    text = str(raw or "").replace("_", " ").replace("-", " ").strip().lower()
    if "intern" in text:
        return "Internship"
    if "part" in text:
        return "Part-time"
    if "contract" in text or "freelance" in text:
        return "Contract"
    return "Full-time"


def _extract_experience(text: str) -> str:
    lowered = text.lower()
    if "intern" in lowered or "fresher" in lowered or "entry level" in lowered or "entry-level" in lowered:
        return "Fresher"
    match = re.search(r"(\d+\s*[-to]+\s*\d+\s*(?:years?|yrs?))", lowered)
    if match:
        return match.group(1)
    match_plus = re.search(r"(\d+\+\s*(?:years?|yrs?))", lowered)
    if match_plus:
        return match_plus.group(1)
    if "senior" in lowered or "staff" in lowered or "lead" in lowered:
        return "3-5 years"
    return "1-3 years"


def _format_salary(min_val, max_val, currency: str | None = None) -> str:
    if not min_val and not max_val:
        return ""
    curr = currency or "USD"
    if min_val and max_val:
        return f"{curr} {min_val:,}-{max_val:,}"
    val = min_val or max_val
    return f"{curr} {val:,}"


class LivePublicJobSourceAdapter(JobSourceAdapter):
    source_name = "LIVE"

    def search_jobs(self, query: str, location: str | None = None, page: int = 1) -> list[dict]:
        jobs, _ = self.search_jobs_with_status(query=query, location=location, page=page)
        return jobs

    def search_jobs_with_status(
        self, query: str, location: str | None = None, page: int = 1,
        candidate_profile: dict | None = None,
    ) -> tuple[list[dict], bool]:
        cleaned_query = (query or "").strip() or self._resume_search_query(candidate_profile or {})
        fetchers = [
            lambda: self._fetch_remotive(cleaned_query),
            self._fetch_arbeitnow,
            self._fetch_himalayas,
        ]
        if get_settings().rapidapi_key:
            fetchers.append(lambda: self._fetch_jsearch(cleaned_query, location))
        settings = get_settings()
        if settings.adzuna_app_id and settings.adzuna_app_key:
            fetchers.append(lambda: self._fetch_adzuna(cleaned_query, location))
        results: list[dict] = []
        succeeded = 0

        with ThreadPoolExecutor(max_workers=len(fetchers)) as pool:
            futures = [pool.submit(fn) for fn in fetchers]
            for fut in futures:
                try:
                    items = fut.result(timeout=14)
                    results.extend(items)
                    succeeded += 1
                except Exception:
                    continue

        if succeeded == 0:
            return [], False

        seen_urls: set[str] = set()
        role_matched: list[dict] = []
        for job in results:
            full_text = job.pop("_full_description", job.get("description") or "")
            check_job = {**job, "description": full_text}
            if cleaned_query and not demo_job_source._matches_query(check_job, cleaned_query):
                continue
            url_key = (job.get("url") or job.get("external_id") or "").lower()
            if url_key in seen_urls:
                continue
            seen_urls.add(url_key)
            role_matched.append(job)

        if location:
            loc_matched = [job for job in role_matched if self._matches_location(job, location)]
            role_matched = loc_matched

        if cleaned_query:
            tokens = demo_job_source._query_tokens(cleaned_query)
            role_matched.sort(
                key=lambda item: (
                    sum(1 for token in tokens if demo_job_source._contains_token(item["title"].lower(), token)),
                    1 if self._matches_location(item, location or "India") else 0,
                ),
                reverse=True,
            )

        return role_matched[:40], True

    def _resume_search_query(self, candidate_profile: dict) -> str:
        for entry in candidate_profile.get("experience") or []:
            if isinstance(entry, dict):
                title = str(entry.get("title") or entry.get("role") or "").strip()
                if title:
                    return title
            elif isinstance(entry, str) and entry.strip():
                return entry.strip()
        skills = []
        for key in ("technical_skills", "skills"):
            for skill in candidate_profile.get(key) or []:
                normalized = str(skill).strip()
                if normalized and normalized.lower() not in {item.lower() for item in skills}:
                    skills.append(normalized)
                if len(skills) >= 3:
                    return " ".join(skills)
        return " ".join(skills)

    def _fetch_jsearch(self, query: str, location: str | None) -> list[dict]:
        settings = get_settings()
        if not settings.rapidapi_key or not query:
            return []
        search_query = f"{query} in {location}" if location else query
        params = urllib.parse.urlencode({"query": search_query, "page": "1", "num_pages": "1"})
        request = urllib.request.Request(
            f"https://jsearch.p.rapidapi.com/search?{params}",
            headers={
                "Accept": "application/json",
                "X-RapidAPI-Key": settings.rapidapi_key,
                "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
            },
        )
        with urllib.request.urlopen(request, timeout=12.0) as response:
            payload = json.loads(response.read().decode("utf-8", errors="replace"))

        jobs = []
        for item in payload.get("data") or []:
            title = str(item.get("job_title") or "").strip()
            if not title:
                continue
            publisher = str(item.get("job_publisher") or "JSearch").strip()
            publisher_key = publisher.lower()
            platform = next((
                known for known in (
                    "LinkedIn", "Indeed", "Glassdoor", "Naukri", "Foundit", "Internshala",
                    "TimesJobs", "Shine.com", "Apna", "WorkIndia", "Job Hai",
                ) if known.lower() in publisher_key
            ), "JSearch")
            city = str(item.get("job_city") or "").strip()
            state = str(item.get("job_state") or "").strip()
            country = str(item.get("job_country") or "").strip()
            location_text = ", ".join(part for part in (city, state, country) if part)
            if item.get("job_is_remote"):
                location_text = f"{location_text} (Remote)" if location_text else "Remote"
            description = _strip_html(item.get("job_description"))
            salary = _format_salary(
                item.get("job_min_salary"), item.get("job_max_salary"),
                item.get("job_salary_currency") or "INR",
            )
            required_experience = item.get("job_required_experience") or {}
            months = required_experience.get("required_experience_in_months") if isinstance(required_experience, dict) else None
            experience = f"{max(0, int(months)) // 12}+ years" if months is not None else _extract_experience(f"{title} {description[:800]}")
            external_id = str(item.get("job_id") or item.get("job_apply_link") or "").strip()
            if not external_id:
                continue
            jobs.append({
                "source": platform,
                "external_id": f"jsearch-{external_id}"[:200],
                "title": title,
                "company": str(item.get("employer_name") or "Company unavailable").strip(),
                "location": location_text or "Location unavailable",
                "description": description[:1400],
                "salary": salary,
                "employment_type": _normalize_employment_type(item.get("job_employment_type")),
                "experience_required": experience,
                "url": str(item.get("job_apply_link") or item.get("job_google_link") or "").strip(),
                "posted_at": _iso_from_timestamp(item.get("job_posted_at_datetime_utc")),
            })
        return jobs

    def _fetch_adzuna(self, query: str, location: str | None) -> list[dict]:
        settings = get_settings()
        if not settings.adzuna_app_id or not settings.adzuna_app_key or not query:
            return []
        params = {
            "app_id": settings.adzuna_app_id,
            "app_key": settings.adzuna_app_key,
            "results_per_page": "20",
            "what": query,
            "content-type": "application/json",
        }
        if location:
            params["where"] = location
        country = re.sub(r"[^a-z]", "", settings.adzuna_country.lower())[:2] or "in"
        payload = _fetch_json(
            f"https://api.adzuna.com/v1/api/jobs/{country}/search/1?{urllib.parse.urlencode(params)}",
            timeout=12.0,
        )
        jobs = []
        for item in payload.get("results") or []:
            title = str(item.get("title") or "").strip()
            external_id = str(item.get("id") or "").strip()
            if not title or not external_id:
                continue
            company = item.get("company") or {}
            job_location = item.get("location") or {}
            location_text = str(job_location.get("display_name") or "").strip()
            description = _strip_html(item.get("description"))
            jobs.append({
                "source": "Adzuna",
                "external_id": f"adzuna-{external_id}"[:200],
                "title": title,
                "company": str(company.get("display_name") or "Company unavailable").strip(),
                "location": location_text or "Location unavailable",
                "description": description[:1400],
                "salary": _format_salary(item.get("salary_min"), item.get("salary_max"), "INR"),
                "employment_type": _normalize_employment_type(item.get("contract_type")),
                "experience_required": _extract_experience(f"{title} {description[:800]}"),
                "url": str(item.get("redirect_url") or "").strip(),
                "posted_at": _iso_from_timestamp(item.get("created")),
            })
        return jobs

    def _matches_location(self, job: dict, location: str) -> bool:
        raw_targets = [part.strip().lower() for part in location.split(",") if part.strip()]
        if not raw_targets:
            return True
        job_loc = str(job.get("location") or "").lower()
        location_aliases = {
            "bangalore": ("bangalore", "bengaluru"),
            "bengaluru": ("bangalore", "bengaluru"),
            "bombay": ("bombay", "mumbai"),
            "mumbai": ("bombay", "mumbai"),
            "gurgaon": ("gurgaon", "gurugram"),
            "gurugram": ("gurgaon", "gurugram"),
            "madras": ("madras", "chennai"),
            "chennai": ("madras", "chennai"),
            "calcutta": ("calcutta", "kolkata"),
            "kolkata": ("calcutta", "kolkata"),
        }
        remote_terms = ("worldwide", "remote", "anywhere", "global")

        for target in raw_targets:
            if target in {"india", "worldwide", "remote", "anywhere"}:
                if not job_loc or target in job_loc or any(term in job_loc for term in remote_terms):
                    return True
                continue
            aliases = location_aliases.get(target, (target,))
            if any(alias in job_loc for alias in aliases) or any(term in job_loc for term in remote_terms):
                return True
        return False

    def _fetch_remotive(self, query: str) -> list[dict]:
        params = {"limit": "35"}
        if query:
            params["search"] = query
        url = "https://remotive.com/api/remote-jobs?" + urllib.parse.urlencode(params)
        payload = _fetch_json(url)
        jobs = []
        for item in payload.get("jobs") or []:
            tags = [str(tag).strip() for tag in (item.get("tags") or []) if str(tag).strip()]
            raw_desc = _strip_html(item.get("description"))
            full_desc = f"Skills: {', '.join(tags[:12])}. {raw_desc}" if tags else raw_desc
            title = str(item.get("title") or "").strip()
            jobs.append(
                {
                    "source": "Remotive",
                    "external_id": f"remotive-{item.get('id')}",
                    "title": title,
                    "company": str(item.get("company_name") or "").strip(),
                    "location": str(item.get("candidate_required_location") or "Worldwide").strip(),
                    "description": full_desc[:1400],
                    "_full_description": full_desc,
                    "salary": str(item.get("salary") or "").strip(),
                    "employment_type": _normalize_employment_type(item.get("job_type")),
                    "experience_required": _extract_experience(f"{title} {raw_desc[:800]}"),
                    "url": str(item.get("url") or "").strip(),
                    "posted_at": _iso_from_timestamp(item.get("publication_date")),
                }
            )
        return jobs

    def _fetch_arbeitnow(self) -> list[dict]:
        payload = _fetch_json("https://www.arbeitnow.com/api/job-board-api")
        jobs = []
        for item in payload.get("data") or []:
            tags = [str(tag).strip() for tag in (item.get("tags") or []) if str(tag).strip()]
            raw_desc = _strip_html(item.get("description"))
            full_desc = f"Tags: {', '.join(tags[:12])}. {raw_desc}" if tags else raw_desc
            title = str(item.get("title") or "").strip()
            job_types = item.get("job_types") or []
            loc = str(item.get("location") or "").strip()
            if item.get("remote") and "remote" not in loc.lower():
                loc = f"{loc} (Remote)".strip() if loc else "Remote"
            jobs.append(
                {
                    "source": "Arbeitnow",
                    "external_id": f"arbeitnow-{item.get('slug')}",
                    "title": title,
                    "company": str(item.get("company_name") or "").strip(),
                    "location": loc or "Remote",
                    "description": full_desc[:1400],
                    "_full_description": full_desc,
                    "salary": "",
                    "employment_type": _normalize_employment_type(job_types[0] if job_types else ""),
                    "experience_required": _extract_experience(f"{title} {raw_desc[:800]}"),
                    "url": str(item.get("url") or "").strip(),
                    "posted_at": _iso_from_timestamp(item.get("created_at")),
                }
            )
        return jobs

    def _fetch_himalayas(self) -> list[dict]:
        payload = _fetch_json("https://himalayas.app/jobs/api?limit=50")
        jobs = []
        for item in payload.get("jobs") or []:
            link = str(item.get("applicationLink") or item.get("guid") or "").strip()
            ext_hash = hashlib.md5(link.encode("utf-8")).hexdigest()[:12]
            raw_desc = _strip_html(item.get("description") or item.get("excerpt"))
            title = str(item.get("title") or "").strip()
            locs = [str(l).strip() for l in (item.get("locationRestrictions") or []) if str(l).strip()]
            jobs.append(
                {
                    "source": "Himalayas",
                    "external_id": f"himalayas-{ext_hash}",
                    "title": title,
                    "company": str(item.get("companyName") or "").strip(),
                    "location": ", ".join(locs) if locs else "Worldwide (Remote)",
                    "description": raw_desc[:1400],
                    "_full_description": raw_desc,
                    "salary": _format_salary(item.get("minSalary"), item.get("maxSalary"), item.get("currency")),
                    "employment_type": _normalize_employment_type(item.get("employmentType")),
                    "experience_required": _extract_experience(f"{title} {raw_desc[:800]}"),
                    "url": link,
                    "posted_at": _iso_from_timestamp(item.get("pubDate")),
                }
            )
        return jobs

    def get_job_details(self, job_id: str):
        return {"external_id": job_id}

    def normalize_job(self, raw_job: dict):
        return demo_job_source.normalize_job(raw_job)

    def supports_application(self, job: dict) -> bool:
        return False

    def start_application(self, job: dict):
        return {"status": "NEEDS_USER_ACTION", "reason": "Open external apply link to continue"}

    def fill_application(self, job: dict, user_profile: dict):
        return {"status": "READY_TO_REVIEW", "fields": []}

    def submit_application(self, job: dict):
        return {"status": "NEEDS_USER_ACTION", "reason": "Manual review required"}


live_job_source = LivePublicJobSourceAdapter()
