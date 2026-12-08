from __future__ import annotations

import html
import re

from app.services.job_matcher import job_matcher_service


class ATSScoreService:
    ACTION_VERB_FORMS = {
        "architect": ("architect", "architected", "architecting"),
        "analyze": ("analyze", "analyzed", "analyzing", "analyse", "analysed", "analysing"),
        "automate": ("automate", "automated", "automating"), "build": ("build", "built", "building"),
        "coordinate": ("coordinate", "coordinated", "coordinating"), "create": ("create", "created", "creating"),
        "deliver": ("deliver", "delivered", "delivering"), "deploy": ("deploy", "deployed", "deploying"),
        "design": ("design", "designed", "designing"), "develop": ("develop", "developed", "developing"),
        "document": ("document", "documented", "documenting"), "engineer": ("engineer", "engineered", "engineering"),
        "execute": ("execute", "executed", "executing"), "improve": ("improve", "improved", "improving"),
        "implement": ("implement", "implemented", "implementing"),
        "increase": ("increase", "increased", "increasing"), "integrate": ("integrate", "integrated", "integrating"),
        "launch": ("launch", "launched", "launching"), "lead": ("lead", "led", "leading"),
        "maintain": ("maintain", "maintained", "maintaining"), "manage": ("manage", "managed", "managing"),
        "mentor": ("mentor", "mentored", "mentoring"), "migrate": ("migrate", "migrated", "migrating"),
        "optimize": ("optimize", "optimized", "optimizing", "optimise", "optimised", "optimising"),
        "orchestrate": ("orchestrate", "orchestrated", "orchestrating"), "perform": ("perform", "performed", "performing"),
        "pioneer": ("pioneer", "pioneered", "pioneering"), "present": ("present", "presented", "presenting"),
        "reduce": ("reduce", "reduced", "reducing"), "refactor": ("refactor", "refactored", "refactoring"),
        "research": ("research", "researched", "researching"), "resolve": ("resolve", "resolved", "resolving"),
        "scale": ("scale", "scaled", "scaling"), "spearhead": ("spearhead", "spearheaded", "spearheading"),
        "streamline": ("streamline", "streamlined", "streamlining"), "support": ("support", "supported", "supporting"),
        "test": ("test", "tested", "testing"), "train": ("train", "trained", "training"),
        "troubleshoot": ("troubleshoot", "troubleshot", "troubleshooting"), "write": ("write", "wrote", "written", "writing"),
    }
    STRONG_ACTION_VERBS = {form for forms in ACTION_VERB_FORMS.values() for form in forms}

    WEAK_PHRASES = [
        "responsible for",
        "worked on",
        "helped with",
        "duties included",
        "assisted in",
        "tasked with",
        "tried to",
    ]

    def analyze(
        self,
        resume_data: dict,
        job_description: str | None = None,
        target_role: str | None = None,
    ) -> dict:
        category_max = {
            "Contact Information": 10,
            "Resume Sections": 10,
            "Keyword Coverage": 25,
            "Action Verbs": 10,
            "Quantified Achievements": 15,
            "Formatting": 10,
            "Experience Relevance": 10,
            "Resume Length": 5,
            "Skills Clarity": 5,
        }

        recommendations: list[str] = []
        strengths: list[str] = []
        issues: list[str] = []
        improvements: list[dict] = []

        raw_text = html.unescape(str(resume_data.get("raw_text") or ""))
        structured_text = self._flatten({key: value for key, value in resume_data.items() if key != "raw_text"})
        # Parsed sections repeat most of the PDF's raw text. Count the source
        # once so word count and length feedback reflect the actual resume.
        text = raw_text.strip() or structured_text
        words = re.findall(r"\w+", text.lower())
        word_count = len(words)

        # 1. Contact Information (10 pts): Email (3), Phone (2), Location (2), Links (3)
        contact_score = 0
        if resume_data.get("email"):
            contact_score += 3
        else:
            issues.append("Missing email address")
            recommendations.append("Add a professional email address in the header.")
            improvements.append(self._improvement("Contact Information", "Email is missing", "Add a professional email address near your name."))

        if resume_data.get("phone"):
            contact_score += 2
        else:
            issues.append("Missing phone number")
            improvements.append(self._improvement("Contact Information", "Phone number is missing", "Add a reachable phone number in the header."))

        if resume_data.get("location"):
            contact_score += 2
        else:
            improvements.append(self._improvement("Contact Information", "Location is not detected", "Add city, state, or Remote preference."))

        links = resume_data.get("links") or {}
        has_links = bool(
            links.get("linkedin")
            or links.get("github")
            or links.get("portfolio")
            or re.search(r"(linkedin\.com|github\.com|gitlab\.com|portfolio)", text.lower())
        )
        if has_links:
            contact_score += 3
            strengths.append("Professional profile links (LinkedIn/GitHub) detected")
        else:
            issues.append("No LinkedIn or GitHub/Portfolio link detected")
            improvements.append(self._improvement("Contact Information", "Missing LinkedIn or GitHub URL", "Include clickable LinkedIn and GitHub/portfolio URLs in your header."))

        # 2. Resume Sections (10 pts)
        core_sections = sum(1 for key in ["summary", "skills", "education"] if resume_data.get(key))
        has_work_or_projects = bool(resume_data.get("experience") or resume_data.get("projects"))
        sections_present = core_sections + int(has_work_or_projects)
        sections_score = min(10, round((sections_present / 4) * 10))
        if sections_score < 7:
            issues.append("Important resume sections are missing or thin")
            recommendations.append("Use standard ATS headings: Summary, Skills, Experience, Projects, Education, and Certifications.")
            improvements.append(self._improvement("Resume Sections", "Some standard sections are missing", "Include clear standard headings so ATS parsers map every section accurately."))

        if not resume_data.get("summary"):
            issues.append("Professional summary is missing")
            recommendations.append("Include a concise 2-3 line summary tailored to your target role.")
            improvements.append(self._improvement("Resume Sections", "Professional summary is missing", "Add a 2-3 line summary highlighting role, core stack, and top measurable outcome."))
        else:
            strengths.append("Professional summary is included")

        # 3. Keyword Coverage & Target JD Alignment (25 pts)
        skills = {str(s).lower() for s in (resume_data.get("skills") or []) if s}
        technical_skills = {str(s).lower() for s in (resume_data.get("technical_skills") or []) if s}
        all_skills = skills | technical_skills
        skill_count = len(all_skills)

        jd_text = " ".join(part.strip() for part in [target_role or "", job_description or ""] if part and part.strip())
        target_match = None
        target_match_note = None
        required_keywords = job_matcher_service.extract_skills(jd_text) if jd_text else set()
        if required_keywords:
            match_info = job_matcher_service.analyze_match(resume_data, jd_text)
            matched_kw = sorted(match_info.get("matched_skills") or [])
            partial_kw = sorted(match_info.get("partial_skills") or [])
            missing_kw = sorted(match_info.get("missing_skills") or [])
            match_pct = round(
                (len(matched_kw) + 0.5 * len(partial_kw)) / len(required_keywords) * 100,
                1,
            )
            keyword_score = min(25, round((match_pct / 100.0) * 25))
            target_match = {
                "match_score": match_pct,
                "matched_keywords": matched_kw,
                "partial_keywords": partial_kw,
                "missing_keywords": missing_kw,
            }
            if missing_kw:
                issues.append(f"Missing {len(missing_kw)} target job keywords: {', '.join(missing_kw[:5])}")
                improvements.append(
                    self._improvement(
                        "Keyword Coverage",
                        f"Missing target role/JD keywords ({', '.join(missing_kw[:4])})",
                        "Incorporate missing truthful keywords naturally into your Skills and Experience bullets.",
                    )
                )
            elif partial_kw:
                strengths.append(f"All target keywords are matched or partially aligned ({len(partial_kw)} partial)")
            else:
                strengths.append("Strong keyword alignment with target role/job description")
        else:
            keyword_score = min(25, skill_count * 2 + (3 if skill_count >= 8 else 0))
            if jd_text:
                target_match_note = "No recognized technical keywords found in the target role/JD. Add the full job description for a meaningful keyword match."
            if skill_count == 0:
                issues.append("Skills section is weak or missing")
                recommendations.append("Add a dedicated skills section with verifiable tools and frameworks.")
                improvements.append(self._improvement("Keyword Coverage", "No verified technical keywords detected", "List exact languages, frameworks, databases, and cloud/DevOps tools you used."))
            elif keyword_score < 16:
                improvements.append(self._improvement("Keyword Coverage", "Limited technical keyword breadth", "Add role-specific tools and frameworks reflected in your projects or work."))
            else:
                strengths.append(f"{skill_count} verified role skills detected")

        # 4. Action Verbs & Ownership Language (10 pts)
        unique_verbs_used = self._action_verb_lemmas(text)
        weak_found = [phrase for phrase in self.WEAK_PHRASES if re.search(r"\b" + re.escape(phrase) + r"\b", text.lower())]
        action_score = max(0, min(10, len(unique_verbs_used) * 2 - len(weak_found) * 2))
        if weak_found:
            issues.append(f"Weak/passive phrasing detected: {', '.join(weak_found[:3])}")
            improvements.append(
                self._improvement(
                    "Action Verbs",
                    f"Passive phrases found ({', '.join(weak_found[:2])})",
                    "Replace passive phrases with direct ownership verbs (Built, Architected, Automated, Reduced, Scaled).",
                )
            )
        if len(unique_verbs_used) < 4:
            issues.append("Limited variety of strong action verbs")
            recommendations.append("Start experience and project bullets with distinct verbs like Built, Automated, Optimized, Scaled, or Reduced.")
            improvements.append(self._improvement("Action Verbs", "Too few unique ownership verbs", "Use varied action verbs at the start of each bullet instead of repeating one verb."))
        elif not weak_found:
            strengths.append(f"Strong ownership verbs used ({len(unique_verbs_used)} distinct)")

        # 5. Quantified Achievements / Google XYZ Impact (15 pts)
        # Strip phone numbers, 4-digit years (1980-2039), and CGPA/GPA scores before counting impact metrics.
        structured_impact = self._flatten({
            "summary": resume_data.get("summary"),
            "experience": resume_data.get("experience"),
            "projects": resume_data.get("projects"),
            "achievements": resume_data.get("achievements"),
        })
        impact_source = raw_text.strip() or structured_impact
        cleaned_impact = re.sub(r"\+?\d[\d\s\-()]{7,}\d", " ", impact_source)
        cleaned_impact = re.sub(r"\b(?:19\d{2}|20[0-3]\d)\b", " ", cleaned_impact)
        cleaned_impact = re.sub(r"\b\d+(?:\.\d+)?\s*/\s*(?:10|4(?:\.0)?)\b", " ", cleaned_impact)

        metric_matches = re.findall(
            r"(?:\$\s?\d+(?:[.,]\d+)?\s*[kmbt]?|\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?x\b|\b\d+(?:[.,]\d+)?\+\s*(?:users|clients|customers|requests|projects|engineers|apis|endpoints|hours|days)?|\b\d+(?:\.\d+)?\s*(?:ms|sec|seconds|mins|minutes|hrs|hours|days|users|clients|customers|requests|rps|queries|tb|gb|mb|lpa|k\b|million\b))",
            cleaned_impact.lower(),
        )
        quantified_hits = len(metric_matches)
        evidence_entries = [*(resume_data.get("experience") or []), *(resume_data.get("projects") or [])]
        evidence_bullets = sum(
            1 for entry in evidence_entries
            if self._action_verb_lemmas(self._flatten(entry))
        )
        if raw_text.strip():
            raw_evidence_bullets = sum(
                1 for line in re.split(r"[\r\n]+|(?<=[.!?])\s+", raw_text)
                if len(re.findall(r"\w+", line)) >= 5 and self._action_verb_lemmas(line)
            )
            evidence_bullets = max(evidence_bullets, raw_evidence_bullets)
        achievement_score = min(15, quantified_hits * 3 + min(6, evidence_bullets * 2))
        if achievement_score < 9:
            issues.append("Few measurable outcomes found in experience/project details")
            recommendations.append("Add specific outcomes where available: what changed, by how much, and through which action (e.g., 'Reduced API latency by 40% across 12k daily requests').")
            improvements.append(self._improvement("Quantified Achievements", f"Only {quantified_hits} measurable impact metric(s) found", "Add concrete numbers (%, latency ms, scale, users, revenue, hours saved) in experience and project bullets."))
        else:
            strengths.append(f"Quantified impact demonstrated ({quantified_hits} measurable metrics)")

        # 6. ATS Parseability & Formatting (10 pts)
        formatting_score = 10
        parse_warnings: list[str] = []
        if word_count < 150:
            formatting_score -= 3
            parse_warnings.append("Extracted text is very short (<150 words); ensure the PDF is text-based, not a scanned image.")
        if len(text) > 12000:
            formatting_score -= 2
            parse_warnings.append("Resume text is very dense (>12,000 chars); trim older details.")
        if "\t" in raw_text:
            formatting_score -= 1
            parse_warnings.append("Tab spacing detected; multi-column tables can scramble ATS reading order.")
        if len(re.findall(r"[│┃┆┇┊┋╔╗╚╝═║]", raw_text)) > 3:
            formatting_score -= 2
            parse_warnings.append("Box-drawing characters detected; avoid heavy ASCII/table borders.")
        formatting_score = max(0, formatting_score)
        if parse_warnings:
            issues.extend(parse_warnings)
            improvements.append(self._improvement("Formatting", parse_warnings[0], "Use a clean single-column, text-selectable PDF with standard headings."))

        # 7. Experience Relevance & Chronology (10 pts)
        experience_entries = resume_data.get("experience") or []
        project_entries = resume_data.get("projects") or []
        exp_words = sum(len(re.findall(r"\w+", self._flatten(entry))) for entry in experience_entries)
        proj_words = sum(len(re.findall(r"\w+", self._flatten(entry))) for entry in project_entries)
        has_dates = any(
            isinstance(entry, dict) and (entry.get("duration_months") or entry.get("start_date"))
            for entry in experience_entries
        )
        experience_score = min(
            10,
            len(experience_entries) * 3
            + min(3, exp_words // 35)
            + min(2, proj_words // 45)
            + (2 if has_dates else 0),
        )
        if not experience_entries and not project_entries:
            issues.append("Experience and project entries are missing")
            recommendations.append("Add Experience or Projects with role/title, dates, stack, and measurable impact bullets.")
            improvements.append(self._improvement("Experience Relevance", "No experience or projects parsed", "Add clear role titles, dates, and 2-4 bullet points per experience/project."))
        elif experience_score < 7:
            improvements.append(self._improvement("Experience Relevance", "Experience/project detail or dates are thin", "Include employment dates and deeper technical/impact details per role."))
        else:
            strengths.append("Experience and project chronology is well-structured")

        # 8. Resume Length (5 pts)
        length_score = 5
        if word_count < 180:
            length_score = 2
            issues.append(f"Resume appears too short ({word_count} words)")
            improvements.append(self._improvement("Resume Length", f"Only {word_count} words detected (ideal 300-850)", "Expand impact bullets across Experience, Projects, and Skills."))
        elif word_count > 1100:
            length_score = 3
            issues.append(f"Resume may be too long ({word_count} words)")
            improvements.append(self._improvement("Resume Length", f"{word_count} words detected (ideal 300-850 for 1-2 pages)", "Tighten older bullets to keep the resume crisp and scannable."))

        # 9. Skills Clarity (5 pts)
        skills_clarity_score = 5 if skill_count >= 6 else max(1, skill_count)
        if skills_clarity_score < 4:
            improvements.append(self._improvement("Skills Clarity", "Skills grouping is thin", "Add a dedicated Skills section with clear, job-relevant skills grouped by category."))

        if resume_data.get("certifications"):
            strengths.append("Certifications detected")

        categories_result = {
            "Contact Information": contact_score,
            "Resume Sections": sections_score,
            "Keyword Coverage": keyword_score,
            "Action Verbs": action_score,
            "Quantified Achievements": achievement_score,
            "Formatting": formatting_score,
            "Experience Relevance": experience_score,
            "Resume Length": length_score,
            "Skills Clarity": skills_clarity_score,
        }
        score = min(100, sum(categories_result.values()))

        if score >= 80:
            ats_grade = "Strong ATS Match"
            strengths.append("Resume meets high ATS parseability and impact standards")
        elif score >= 60:
            ats_grade = "Moderate — Needs Polish"
        else:
            ats_grade = "Needs Improvement"

        category_details = {}
        for name, value in categories_result.items():
            max_score = category_max[name]
            pct = value / max_score if max_score else 0
            category_details[name] = {
                "score": value,
                "max": max_score,
                "status": self._status(pct),
                "feedback": self._category_feedback(name, pct),
            }

        return {
            "score": score,
            "ats_grade": ats_grade,
            "word_count": word_count,
            "quantified_metrics_count": quantified_hits,
            "unique_action_verbs_count": len(unique_verbs_used),
            "weak_phrases": weak_found,
            "target_match": target_match,
            "target_match_note": target_match_note,
            "categories": category_details,
            "strengths": strengths,
            "issues": issues,
            "recommendations": recommendations,
            "improvements": improvements[:8],
        }

    def _flatten(self, value) -> str:
        if value is None:
            return ""
        if isinstance(value, str):
            return value
        if isinstance(value, list):
            return " ".join(self._flatten(item) for item in value)
        if isinstance(value, dict):
            return " ".join(self._flatten(item) for item in value.values())
        return str(value)

    def _status(self, pct: float) -> str:
        if pct >= 0.75:
            return "Strong"
        if pct >= 0.45:
            return "Needs improvement"
        return "Weak"

    @classmethod
    def _action_verb_lemmas(cls, text: str) -> set[str]:
        forms_to_lemma = {
            form: lemma
            for lemma, forms in cls.ACTION_VERB_FORMS.items()
            for form in forms
        }
        tokens = re.findall(r"[a-z]+", html.unescape(str(text)).lower())
        return {forms_to_lemma[word] for word in tokens if word in forms_to_lemma}

    def _category_feedback(self, category: str, pct: float) -> str:
        if pct >= 0.75:
            return "Meets enterprise ATS standards."
        feedback = {
            "Contact Information": "Include email, phone, location, and LinkedIn/GitHub URLs in plain text header.",
            "Resume Sections": "Use standard headings: Summary, Skills, Experience, Projects, Education.",
            "Keyword Coverage": "Add exact role/job-description technical skills reflected in your work.",
            "Action Verbs": "Start bullets with distinct ownership verbs; avoid 'responsible for' or 'worked on'.",
            "Quantified Achievements": "Add concrete outcomes where available, such as percentages, time saved, scale, revenue, or users.",
            "Formatting": "Keep layout single-column, text-selectable PDF without tables or heavy symbols.",
            "Experience Relevance": "Include role titles, date ranges, tech stack, and impact bullets.",
            "Resume Length": "Target 300-850 words for sharp 1-2 page readability.",
            "Skills Clarity": "Group technical skills clearly by category.",
        }
        return feedback.get(category, "This area needs more resume detail.")

    def _improvement(self, category: str, issue: str, action: str) -> dict:
        return {
            "category": category,
            "issue": issue,
            "action": action,
        }


ats_score_service = ATSScoreService()
