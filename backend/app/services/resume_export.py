"""Export and deterministic profile+upload merge logic for Resume Studio."""

from __future__ import annotations

import copy
import re
import uuid
from typing import Any, Literal, Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.candidate import CandidateProfile
from app.models.resume import Resume, ResumeAnalysis, ResumeSuggestion, ResumeVersion, SuggestionStatus
from app.services.resume_builder import (
    ResumeTemplate,
    build_resume_docx_from_data,
    build_resume_pdf_from_data,
    normalize_parsed_resume_data,
    safe_resume_filename,
)
from app.services.resume_service import ResumeService

SectionChoice = Literal["resume", "profile", "merge"]


def _year_sort_key(text: str) -> int:
    years = [int(y) for y in re.findall(r"\b(?:19|20)\d{2}\b", text or "")]
    if re.search(r"\b(?:present|current)\b", text or "", re.I):
        return 9999
    return max(years) if years else 0


async def _load_resume_with_versions(
    db: AsyncSession, resume_id: uuid.UUID, profile_id: uuid.UUID
) -> tuple[Resume, list[ResumeVersion], list[ResumeSuggestion]]:
    result = await db.execute(
        select(Resume)
        .where(Resume.id == resume_id, Resume.candidate_profile_id == profile_id)
        .options(
            selectinload(Resume.versions),
            selectinload(Resume.analyses).selectinload(ResumeAnalysis.suggestions),
        )
    )
    resume = result.scalar_one_or_none()
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found.")
    versions = sorted(resume.versions or [], key=lambda v: v.version_number, reverse=True)
    accepted: list[ResumeSuggestion] = []
    for analysis in resume.analyses or []:
        for sug in analysis.suggestions or []:
            if sug.status == SuggestionStatus.ACCEPTED:
                accepted.append(sug)
    return resume, versions, accepted


def _select_version_content(
    resume: Resume, versions: list[ResumeVersion], version: str = "latest"
) -> dict[str, Any]:
    if version != "latest":
        try:
            ver_num = int(version)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="Version must be 'latest' or a positive integer.") from exc
        matched = next((v for v in versions if v.version_number == ver_num), None)
        if not matched:
            raise HTTPException(status_code=404, detail=f"Resume version {ver_num} was not found.")
        return copy.deepcopy(matched.content or {})
    if resume.parsed_data:
        return copy.deepcopy(resume.parsed_data)
    if versions:
        return copy.deepcopy(versions[0].content or {})
    raise HTTPException(status_code=422, detail="Resume has no parsed data to export yet.")


def _replace_in_value(value: Any, original: str, replacement: str) -> tuple[Any, bool]:
    if isinstance(value, str):
        if original in value:
            return value.replace(original, replacement, 1), True
        return value, False
    if isinstance(value, list):
        replaced = False
        out = []
        for item in value:
            if not replaced:
                new_item, did = _replace_in_value(item, original, replacement)
                out.append(new_item)
                replaced = did
            else:
                out.append(item)
        return out, replaced
    if isinstance(value, dict):
        replaced = False
        out_dict = {}
        for k, v in value.items():
            if not replaced:
                new_v, did = _replace_in_value(v, original, replacement)
                out_dict[k] = new_v
                replaced = did
            else:
                out_dict[k] = v
        return out_dict, replaced
    return value, False


def _apply_accepted_suggestions(
    contact: dict[str, Any],
    sections: dict[str, Any],
    accepted: list[ResumeSuggestion],
    content_dict: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any], Optional[str]]:
    # Also check inline accepted_suggestions stored on parsed_data (if any)
    pairs: list[tuple[str, str]] = []
    for sug in accepted:
        orig = (sug.original_text or "").strip()
        repl = (sug.suggested_text or "").strip()
        if orig and repl:
            pairs.append((orig, repl))
    for item in content_dict.get("accepted_suggestions") or []:
        if isinstance(item, dict):
            orig = str(item.get("original_text") or "").strip()
            repl = str(item.get("suggested_text") or "").strip()
            if orig and repl and (orig, repl) not in pairs:
                pairs.append((orig, repl))

    unmatched: list[tuple[str, str]] = []
    for orig, repl in pairs:
        new_sections, did = _replace_in_value(sections, orig, repl)
        if did:
            sections = new_sections
        else:
            unmatched.append((orig, repl))

    if not unmatched:
        return contact, sections, None

    enhanced_text = str(content_dict.get("enhanced_text") or "").strip()
    if enhanced_text:
        re_parsed = ResumeService.parse_resume_text(enhanced_text)
        re_contact, re_sections = normalize_parsed_resume_data(re_parsed)
        for key in ("email", "phone", "full_name", "location", "links"):
            if not re_contact.get(key) and contact.get(key):
                re_contact[key] = contact[key]
        return (
            re_contact,
            re_sections,
            "One or more accepted enhancements were rendered from reconstructed enhanced text.",
        )

    # Append unmatched accepted improvements cleanly under summary/notes if no enhanced_text
    return (
        contact,
        sections,
        f"{len(unmatched)} accepted enhancement(s) could not be matched to a structured field.",
    )


def _profile_to_normalized(profile: CandidateProfile) -> tuple[dict[str, Any], dict[str, Any]]:
    user = profile.user
    contact = {
        "full_name": str(getattr(user, "full_name", "") or "").strip(),
        "email": str(getattr(user, "email", "") or "").strip(),
        "phone": str(getattr(profile, "phone", "") or "").strip(),
        "location": str(getattr(profile, "location", "") or "").strip(),
        "links": [
            str(u).strip()
            for u in (getattr(profile, "linkedin_url", None), getattr(profile, "github_url", None))
            if u and str(u).strip()
        ],
    }
    skills = list(dict.fromkeys(str(s).strip() for s in (profile.key_skills or []) if str(s).strip()))
    experience = []
    for exp in profile.experience_history or []:
        dates = f"{exp.start_date} - {'Present' if exp.is_current else (exp.end_date or 'Present')}" if exp.start_date else ""
        bullets = [ln.strip(" •-*") for ln in (exp.description or "").splitlines() if ln.strip(" •-*")]
        experience.append({
            "role": str(exp.job_title or "").strip(),
            "company": str(exp.company_name or "").strip(),
            "date_range": dates,
            "bullets": bullets,
        })
    education = []
    for edu in profile.education_history or []:
        degree = str(edu.degree or "").strip()
        if edu.field_of_study:
            degree = f"{degree} in {edu.field_of_study}" if degree else str(edu.field_of_study).strip()
        year = "Present" if edu.is_current else (str(edu.end_year) if edu.end_year else "")
        education.append({
            "degree": degree,
            "institution": str(edu.institution or "").strip(),
            "year": year,
        })
    projects = []
    for proj in getattr(profile, "projects", None) or []:
        if isinstance(proj, dict):
            name = str(proj.get("name") or "").strip()
            desc = str(proj.get("description") or "").strip()
            if name or desc:
                projects.append({"name": name, "tech": "", "bullets": [desc] if desc else []})
    certifications = []
    for cert in getattr(profile, "certifications", None) or []:
        if isinstance(cert, dict):
            label = " — ".join(str(v).strip() for v in (cert.get("name"), cert.get("issuer"), cert.get("issue_date")) if v and str(v).strip())
            if label:
                certifications.append(label)
    summary = str(getattr(profile, "professional_summary", None) or getattr(profile, "career_goals", None) or "").strip()
    sections = {
        "summary": summary,
        "skills": skills,
        "experience": experience,
        "education": education,
        "projects": projects,
        "certifications": certifications,
        "languages": [],
        "awards": [],
    }
    return contact, sections


def _merge_resume_and_profile(
    r_contact: dict[str, Any],
    r_sections: dict[str, Any],
    p_contact: dict[str, Any],
    p_sections: dict[str, Any],
    choices: dict[str, SectionChoice] | None = None,
) -> tuple[dict[str, Any], dict[str, Any], list[dict[str, Any]]]:
    choices = choices or {}
    conflicts: list[dict[str, Any]] = []

    def choice_for(section_name: str) -> SectionChoice:
        val = choices.get(section_name, "merge")
        return val if val in ("resume", "profile", "merge") else "merge"

    # Contact
    c_choice = choice_for("contact")
    if c_choice == "resume":
        merged_contact = dict(r_contact)
    elif c_choice == "profile":
        merged_contact = dict(p_contact)
    else:
        merged_contact = {}
        for field in ("full_name", "email", "phone", "location"):
            pv = p_contact.get(field) or ""
            rv = r_contact.get(field) or ""
            if pv and rv and pv.casefold() != rv.casefold():
                conflicts.append({"section": "contact", "field": field, "profile_value": pv, "resume_value": rv, "chosen": "profile"})
            merged_contact[field] = pv or rv
        merged_contact["links"] = list(dict.fromkeys([*(p_contact.get("links") or []), *(r_contact.get("links") or [])]))

    # Summary
    s_choice = choice_for("summary")
    if s_choice == "resume":
        merged_summary = r_sections.get("summary") or ""
    elif s_choice == "profile":
        merged_summary = p_sections.get("summary") or ""
    else:
        ps = p_sections.get("summary") or ""
        rs = r_sections.get("summary") or ""
        if ps and rs and ps.casefold() != rs.casefold():
            conflicts.append({"section": "summary", "field": "summary", "profile_value": ps[:120], "resume_value": rs[:120], "chosen": "profile"})
        merged_summary = ps or rs

    # Skills
    sk_choice = choice_for("skills")
    if sk_choice == "resume":
        merged_skills = list(r_sections.get("skills") or [])
    elif sk_choice == "profile":
        merged_skills = list(p_sections.get("skills") or [])
    else:
        seen_skills: set[str] = set()
        merged_skills = []
        for s in [*(p_sections.get("skills") or []), *(r_sections.get("skills") or [])]:
            if s.casefold() not in seen_skills:
                seen_skills.add(s.casefold())
                merged_skills.append(s)

    # Experience
    ex_choice = choice_for("experience")
    if ex_choice == "resume":
        merged_exp = list(r_sections.get("experience") or [])
    elif ex_choice == "profile":
        merged_exp = list(p_sections.get("experience") or [])
    else:
        exp_map: dict[tuple[str, str], dict[str, Any]] = {}
        for exp in p_sections.get("experience") or []:
            key = (exp.get("company", "").casefold(), exp.get("role", "").casefold())
            exp_map[key] = exp
        for exp in r_sections.get("experience") or []:
            key = (exp.get("company", "").casefold(), exp.get("role", "").casefold())
            if key in exp_map and key != ("", ""):
                p_exp = exp_map[key]
                if p_exp.get("date_range") != exp.get("date_range") or p_exp.get("bullets") != exp.get("bullets"):
                    conflicts.append({
                        "section": "experience",
                        "field": f"{exp.get('role')} @ {exp.get('company')}".strip(" @"),
                        "profile_value": p_exp.get("date_range") or ", ".join(p_exp.get("bullets") or [])[:100],
                        "resume_value": exp.get("date_range") or ", ".join(exp.get("bullets") or [])[:100],
                        "chosen": "profile",
                    })
            else:
                exp_map[key] = exp
        merged_exp = sorted(exp_map.values(), key=lambda e: _year_sort_key(e.get("date_range", "")), reverse=True)

    # Education
    ed_choice = choice_for("education")
    if ed_choice == "resume":
        merged_edu = list(r_sections.get("education") or [])
    elif ed_choice == "profile":
        merged_edu = list(p_sections.get("education") or [])
    else:
        edu_map: dict[tuple[str, str], dict[str, Any]] = {}
        for edu in p_sections.get("education") or []:
            key = (edu.get("institution", "").casefold(), edu.get("degree", "").casefold())
            edu_map[key] = edu
        for edu in r_sections.get("education") or []:
            key = (edu.get("institution", "").casefold(), edu.get("degree", "").casefold())
            if key in edu_map and key != ("", ""):
                p_edu = edu_map[key]
                if p_edu.get("year") != edu.get("year"):
                    conflicts.append({
                        "section": "education",
                        "field": f"{edu.get('degree')} — {edu.get('institution')}".strip(" —"),
                        "profile_value": p_edu.get("year") or "",
                        "resume_value": edu.get("year") or "",
                        "chosen": "profile",
                    })
            else:
                edu_map[key] = edu
        merged_edu = sorted(edu_map.values(), key=lambda e: _year_sort_key(e.get("year", "")), reverse=True)

    # Projects
    pr_choice = choice_for("projects")
    if pr_choice == "resume":
        merged_proj = list(r_sections.get("projects") or [])
    elif pr_choice == "profile":
        merged_proj = list(p_sections.get("projects") or [])
    else:
        proj_map: dict[str, dict[str, Any]] = {}
        for proj in p_sections.get("projects") or []:
            proj_map[(proj.get("name") or "").casefold()] = proj
        for proj in r_sections.get("projects") or []:
            k = (proj.get("name") or "").casefold()
            if k in proj_map and k:
                if proj_map[k].get("bullets") != proj.get("bullets"):
                    conflicts.append({
                        "section": "projects",
                        "field": proj.get("name") or "Project",
                        "profile_value": "; ".join(proj_map[k].get("bullets") or [])[:100],
                        "resume_value": "; ".join(proj.get("bullets") or [])[:100],
                        "chosen": "profile",
                    })
            else:
                proj_map[k] = proj
        merged_proj = list(proj_map.values())

    # Certifications
    ce_choice = choice_for("certifications")
    if ce_choice == "resume":
        merged_certs = list(r_sections.get("certifications") or [])
    elif ce_choice == "profile":
        merged_certs = list(p_sections.get("certifications") or [])
    else:
        seen_c: set[str] = set()
        merged_certs = []
        for cert in [*(p_sections.get("certifications") or []), *(r_sections.get("certifications") or [])]:
            if cert.casefold() not in seen_c:
                seen_c.add(cert.casefold())
                merged_certs.append(cert)

    merged_sections = {
        "summary": merged_summary,
        "skills": merged_skills,
        "experience": merged_exp,
        "education": merged_edu,
        "projects": merged_proj,
        "certifications": merged_certs,
        "languages": list(r_sections.get("languages") or []),
        "awards": list(r_sections.get("awards") or []),
    }
    return merged_contact, merged_sections, conflicts


class ResumeExportService:
    @staticmethod
    async def export_enhanced_resume(
        db: AsyncSession,
        resume_id: uuid.UUID,
        profile_id: uuid.UUID,
        version: str = "latest",
        template: ResumeTemplate = "standard",
        file_format: str = "pdf",
    ) -> tuple[bytes, str, Optional[str]]:
        resume, versions, accepted = await _load_resume_with_versions(db, resume_id, profile_id)
        content_dict = _select_version_content(resume, versions, version)
        contact, sections = normalize_parsed_resume_data(content_dict)
        contact, sections, export_notes = _apply_accepted_suggestions(contact, sections, accepted, content_dict)
        builder = build_resume_pdf_from_data if file_format == "pdf" else build_resume_docx_from_data
        raw_bytes = builder(contact, sections, template)
        filename = safe_resume_filename(contact.get("full_name") or resume.file_name, template, file_format)
        return raw_bytes, filename, export_notes

    @staticmethod
    async def refined_preview(
        db: AsyncSession,
        resume_id: uuid.UUID,
        profile_id: uuid.UUID,
        version: str = "latest",
        choices: dict[str, SectionChoice] | None = None,
    ) -> dict[str, Any]:
        resume, versions, accepted = await _load_resume_with_versions(db, resume_id, profile_id)
        content_dict = _select_version_content(resume, versions, version)
        r_contact, r_sections = normalize_parsed_resume_data(content_dict)
        r_contact, r_sections, _ = _apply_accepted_suggestions(r_contact, r_sections, accepted, content_dict)

        prof_res = await db.execute(
            select(CandidateProfile)
            .where(CandidateProfile.id == profile_id)
            .options(
                selectinload(CandidateProfile.user),
                selectinload(CandidateProfile.education_history),
                selectinload(CandidateProfile.experience_history),
            )
        )
        profile = prof_res.scalar_one_or_none()
        if not profile:
            raise HTTPException(status_code=404, detail="Candidate profile not found.")
        p_contact, p_sections = _profile_to_normalized(profile)
        merged_contact, merged_sections, conflicts = _merge_resume_and_profile(
            r_contact, r_sections, p_contact, p_sections, choices
        )
        return {
            "contact": merged_contact,
            "sections": merged_sections,
            "conflicts": conflicts,
            "accepted_enhancements_count": len(accepted),
            "extraction_confidence": resume.extraction_confidence,
        }

    @staticmethod
    async def export_refined_resume(
        db: AsyncSession,
        resume_id: uuid.UUID,
        profile_id: uuid.UUID,
        version: str = "latest",
        template: ResumeTemplate = "standard",
        file_format: str = "pdf",
        choices: dict[str, SectionChoice] | None = None,
    ) -> tuple[bytes, str]:
        preview = await ResumeExportService.refined_preview(db, resume_id, profile_id, version, choices)
        builder = build_resume_pdf_from_data if file_format == "pdf" else build_resume_docx_from_data
        raw_bytes = builder(preview["contact"], preview["sections"], template)
        filename = safe_resume_filename(preview["contact"].get("full_name") or "refined", template, file_format)
        return raw_bytes, filename
