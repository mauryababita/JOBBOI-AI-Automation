"""Open real job-site searches in a user-controlled Selenium browser.

This module intentionally navigates to each site's normal search UI. It does
not scrape, copy, or persist the site's listing content.
"""

from __future__ import annotations

import os
import threading
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlencode

from app.config import get_settings

PLATFORM_URLS = {
    "Naukri": lambda q, l: f"https://www.naukri.com/{quote(q.strip().replace(' ', '-'))}-jobs-in-{quote(l.strip().replace(' ', '-'))}",
    "LinkedIn": lambda q, l: "https://www.linkedin.com/jobs/search/?" + urlencode({"keywords": q, "location": l}),
    "Indeed": lambda q, l: "https://www.indeed.com/jobs?" + urlencode({"q": q, "l": l}),
    "Glassdoor": lambda q, l: "https://www.glassdoor.co.in/Job/jobs.htm?" + urlencode({"sc.keyword": q, "locKeyword": l}),
    "TimesJobs": lambda q, l: "https://www.timesjobs.com/candidate/job-search.html?" + urlencode({"txtKeywords": q, "txtLocation": l}),
    "Shine.com": lambda q, l: f"https://www.shine.com/job-search/{quote(q.strip().replace(' ', '-'))}-jobs-in-{quote(l.strip().replace(' ', '-'))}",
    "Foundit": lambda q, l: "https://www.foundit.in/srp/results?" + urlencode({"query": q, "locations": l}),
    "Internshala": lambda q, l: f"https://internshala.com/jobs/keywords-{quote(q.strip().replace(' ', '-'))}/location-{quote(l.strip().replace(' ', '-'))}/",
    "WorkIndia": lambda q, l: "https://www.google.com/search?" + urlencode({"q": f"site:workindia.in {q} jobs {l}"}),
    "Job Hai": lambda q, l: "https://www.google.com/search?" + urlencode({"q": f"site:jobhai.com {q} jobs {l}"}),
    "Apna": lambda q, l: "https://apna.co/jobs/" + quote(q.strip().replace(' ', '-')),
}

_drivers: dict[int, Any] = {}
_lock = threading.RLock()


def _profile_dir(user_id: int) -> Path:
    if os.name == "nt":
        base = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    else:
        base = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share"))
    profile = base / "JobBotAI" / "SeleniumProfiles" / str(user_id)
    profile.mkdir(parents=True, exist_ok=True)
    return profile


def _get_driver(user_id: int):
    remote_url = get_settings().selenium_remote_url.strip()
    if Path("/.dockerenv").exists() and not remote_url:
        raise RuntimeError(
            "Cloud container me local Chrome nahi hota. SELENIUM_REMOTE_URL configure karein "
            "ya logged-in desktop Chrome ke liye backend ko Windows par `run.ps1 -Local` se chalayein."
        )

    driver = _drivers.get(user_id)
    if driver is not None:
        try:
            driver.current_url
            return driver
        except Exception:
            _drivers.pop(user_id, None)

    try:
        from selenium import webdriver
    except ImportError as exc:
        raise RuntimeError("Selenium install nahi hai. Backend requirements dobara install karein.") from exc

    options = webdriver.ChromeOptions()
    options.add_argument("--disable-notifications")
    options.add_argument("--start-maximized")
    if remote_url:
        driver = webdriver.Remote(command_executor=remote_url, options=options)
    else:
        options.add_argument(f"--user-data-dir={_profile_dir(user_id)}")
        driver = webdriver.Chrome(options=options)
    _drivers[user_id] = driver
    return driver


def build_live_search_urls(query: str, location: str, platforms: list[str]) -> list[dict[str, str]]:
    if not query.strip():
        raise ValueError("Search query is required")

    selected = [name for name in dict.fromkeys(platforms) if name in PLATFORM_URLS]
    if not selected:
        raise ValueError("Select at least one supported platform")

    return [
        {"platform": platform, "url": PLATFORM_URLS[platform](query, location or "India")}
        for platform in selected
    ]


def open_live_searches(user_id: int, query: str, location: str, platforms: list[str]) -> list[dict[str, str]]:
    targets = build_live_search_urls(query, location, platforms)
    opened = []
    with _lock:
        driver = _get_driver(user_id)
        for index, target in enumerate(targets):
            url = target["url"]
            if index == 0 and len(driver.window_handles) == 1 and not driver.current_url.startswith("http"):
                driver.get(url)
            else:
                driver.switch_to.new_window("tab")
                driver.get(url)
            opened.append(target)
    return opened


def close_live_search(user_id: int) -> bool:
    with _lock:
        driver = _drivers.pop(user_id, None)
        if driver is None:
            return False
        try:
            driver.quit()
        except Exception:
            pass
        return True


def close_all_live_searches() -> None:
    with _lock:
        for user_id in list(_drivers):
            close_live_search(user_id)
