"""Professional, fact-preserving DOCX resume templates from a saved profile."""

import io
import re
from typing import Any, Literal

try:
    import fitz
except (ImportError, Exception):
    fitz = None
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt, RGBColor

ResumeTemplate = Literal["standard", "modern", "classic", "compact"]
TEMPLATES: dict[str, dict[str, Any]] = {
    "standard": {"accent": "334155", "ink": "172033", "font": "Arial", "name_size": 23, "top": 0.62, "bottom": 0.62, "section_before": 10, "section_after": 4, "center": False},
    "modern": {"accent": "5B21B6", "ink": "172554", "font": "Arial", "name_size": 25, "top": 0.62, "bottom": 0.62, "section_before": 10, "section_after": 4, "center": False},
    "classic": {"accent": "17365D", "ink": "1F2937", "font": "Georgia", "name_size": 22, "top": 0.72, "bottom": 0.72, "section_before": 12, "section_after": 5, "center": True},
    "compact": {"accent": "0F766E", "ink": "1F2937", "font": "Arial", "name_size": 20, "top": 0.45, "bottom": 0.45, "section_before": 7, "section_after": 3, "center": False},
}


def build_profile_resume_docx(user: Any, profile: Any, template: ResumeTemplate = "modern") -> bytes:
    """Build a styled DOCX using only saved profile fields and user-written text."""
    if template not in TEMPLATES:
        raise ValueError("Choose a supported resume layout.")
    style = TEMPLATES[template]
    education = list(profile.education_history or [])
    experience = list(profile.experience_history or [])
    skills = list(dict.fromkeys(str(skill).strip() for skill in (profile.key_skills or []) if str(skill).strip()))
    objective = (profile.career_goals or "").strip()
    summary = (getattr(profile, "professional_summary", None) or "").strip()
    projects = list(getattr(profile, "projects", None) or [])
    certifications = list(getattr(profile, "certifications", None) or [])
    if not (education or experience or skills or objective or summary or projects or certifications):
        raise ValueError("Add profile details before generating a resume.")

    document = Document()
    section = document.sections[0]
    section.top_margin = Inches(style["top"])
    section.bottom_margin = Inches(style["bottom"])
    section.left_margin = Inches(0.78)
    section.right_margin = Inches(0.78)
    normal = document.styles["Normal"]
    normal.font.name = style["font"]
    normal.font.size = Pt(9.5 if template != "compact" else 9)
    normal.font.color.rgb = RGBColor.from_string("374151")
    normal.paragraph_format.space_after = Pt(3)
    normal.paragraph_format.line_spacing = 1.08
    heading_style = document.styles["Heading 1"]
    heading_style.font.name = style["font"]
    heading_style.font.size = Pt(11 if template != "compact" else 10)
    heading_style.font.bold = True
    heading_style.font.color.rgb = RGBColor.from_string(style["accent"])
    heading_style.paragraph_format.keep_with_next = True

    name = (getattr(user, "full_name", None) or "Candidate").strip()
    alignment = WD_ALIGN_PARAGRAPH.CENTER if style["center"] else WD_ALIGN_PARAGRAPH.LEFT
    title = document.add_paragraph()
    title.alignment = alignment
    title.paragraph_format.space_after = Pt(2)
    name_run = title.add_run(name)
    name_run.bold = True
    name_run.font.name = style["font"]
    name_run.font.size = Pt(style["name_size"])
    name_run.font.color.rgb = RGBColor.from_string(style["ink"])

    target_role = (profile.target_role or "").strip()
    if target_role:
        role = document.add_paragraph()
        role.alignment = alignment
        role.paragraph_format.space_after = Pt(4)
        role_run = role.add_run(target_role)
        role_run.bold = template == "modern"
        role_run.font.size = Pt(9 if template == "compact" else 10)
        role_run.font.color.rgb = RGBColor.from_string(style["accent"])

    contact = [value.strip() for value in (
        getattr(user, "email", None), getattr(profile, "phone", None), getattr(profile, "location", None),
        getattr(profile, "linkedin_url", None), getattr(profile, "github_url", None),
    ) if isinstance(value, str) and value.strip()]
    if contact:
        contact_line = document.add_paragraph("  ·  ".join(contact))
        contact_line.alignment = alignment
        contact_line.paragraph_format.space_after = Pt(8)
        for run in contact_line.runs:
            run.font.size = Pt(9 if template != "compact" else 8.5)
            run.font.color.rgb = RGBColor.from_string("64748B")

    def add_heading(label: str) -> None:
        paragraph = document.add_heading(label, level=1)
        paragraph.paragraph_format.space_before = Pt(style["section_before"])
        paragraph.paragraph_format.space_after = Pt(style["section_after"])

    def add_description(text: str) -> None:
        for line in text.splitlines():
            content = line.strip()
            if not content:
                continue
            if re.match(r"^(?:[-*•]|\d+[.)])\s+", content):
                paragraph = document.add_paragraph(style="List Bullet")
                paragraph.paragraph_format.space_after = Pt(2)
                paragraph.add_run(re.sub(r"^(?:[-*•]|\d+[.)])\s+", "", content))
            else:
                paragraph = document.add_paragraph(content)
                paragraph.paragraph_format.space_after = Pt(3)

    if summary:
        add_heading("Profile Summary")
        add_description(summary)
    elif objective:
        add_heading("Career Objective")
        add_description(objective)

    if skills:
        add_heading("Skills")
        paragraph = document.add_paragraph("  ·  ".join(skills))
        paragraph.paragraph_format.space_after = Pt(2)

    if experience:
        add_heading("Experience" if getattr(profile, "candidate_type", None) == "student_fresher" else "Professional Experience")
        for item in experience:
            job_title = (item.job_title or "").strip()
            company = (item.company_name or "").strip()
            heading = document.add_paragraph()
            heading.paragraph_format.keep_with_next = bool((item.description or "").strip())
            heading.paragraph_format.space_after = Pt(1)
            main = " — ".join(part for part in (job_title, company) if part)
            run = heading.add_run(main)
            run.bold = True
            run.font.color.rgb = RGBColor.from_string(style["ink"])
            dates = " – ".join(str(value).strip() for value in (item.start_date, item.end_date or ("Present" if item.is_current else None)) if value and str(value).strip())
            if dates:
                meta = document.add_paragraph(dates)
                meta.paragraph_format.space_after = Pt(2)
                for meta_run in meta.runs:
                    meta_run.italic = True
                    meta_run.font.size = Pt(8.5)
                    meta_run.font.color.rgb = RGBColor.from_string("64748B")
            add_description((item.description or "").strip())

    if education:
        add_heading("Education")
        for item in education:
            qualification = " — ".join(str(part).strip() for part in (item.degree, item.field_of_study) if part and str(part).strip())
            institution = (item.institution or "").strip()
            years = " – ".join(str(year) for year in (item.start_year, item.end_year or ("Present" if item.is_current else None)) if year)
            details = " · ".join(part for part in (institution, years) if part)
            paragraph = document.add_paragraph()
            paragraph.paragraph_format.space_after = Pt(1)
            first = paragraph.add_run(qualification or institution)
            first.bold = True
            first.font.color.rgb = RGBColor.from_string(style["ink"])
            if details and details != qualification and details != institution:
                meta = document.add_paragraph(details)
                meta.paragraph_format.space_after = Pt(2)
                for run in meta.runs:
                    run.font.size = Pt(8.5)
                    run.font.color.rgb = RGBColor.from_string("64748B")
            if item.grade:
                document.add_paragraph(f"Grade: {item.grade.strip()}")

    if projects:
        add_heading("Projects")
        for project in projects:
            if not isinstance(project, dict):
                continue
            title = str(project.get("name") or "").strip()
            role = str(project.get("role") or "").strip()
            if title:
                paragraph = document.add_paragraph()
                paragraph.paragraph_format.keep_with_next = True
                paragraph.add_run(" — ".join(part for part in (title, role) if part)).bold = True
            technologies = project.get("technologies")
            if isinstance(technologies, list) and technologies:
                document.add_paragraph("Technologies: " + ", ".join(str(item) for item in technologies if str(item).strip()))
            add_description(str(project.get("description") or ""))
            if project.get("url"):
                document.add_paragraph(str(project["url"]))

    if certifications:
        add_heading("Certifications")
        for certification in certifications:
            if not isinstance(certification, dict):
                continue
            label = " — ".join(str(value).strip() for value in (certification.get("name"), certification.get("issuer"), certification.get("issue_date")) if value and str(value).strip())
            if label:
                document.add_paragraph(label)

    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def build_profile_resume_pdf(user: Any, profile: Any, template: ResumeTemplate = "modern") -> bytes:
    """Create a clean, single-column, ATS-friendly PDF from saved profile data."""
    if fitz is None:
        raise ValueError("PDF resume generation requires PyMuPDF (fitz) runtime support.")
    if template not in TEMPLATES:
        raise ValueError("Choose a supported resume layout.")
    education = list(profile.education_history or [])
    experience = list(profile.experience_history or [])
    skills = list(dict.fromkeys(str(skill).strip() for skill in (profile.key_skills or []) if str(skill).strip()))
    objective = (profile.career_goals or "").strip()
    summary = (getattr(profile, "professional_summary", None) or "").strip()
    projects = list(getattr(profile, "projects", None) or [])
    certifications = list(getattr(profile, "certifications", None) or [])
    if not (education or experience or skills or objective or summary or projects or certifications):
        raise ValueError("Add profile details before generating a resume.")

    style = TEMPLATES[template]
    accent_hex = style["accent"]
    ink_hex = style["ink"]

    def color(value: str) -> tuple[float, float, float]:
        return tuple(int(value[index:index + 2], 16) / 255 for index in (0, 2, 4))

    accent, ink = color(accent_hex), color(ink_hex)
    left = 42 if template == "compact" else 52
    right = 42 if template == "compact" else 52
    top = 40 if template == "compact" else 48
    bottom = 42
    page_width, page_height = fitz.paper_size("a4")
    body_size = 8.7 if template == "compact" else 9.4
    line_height = body_size * 1.42
    doc = fitz.open()
    page = doc.new_page(width=page_width, height=page_height)
    y = top

    def clean(text: Any) -> str:
        # Standard PDF fonts support Windows-1252. Replace unsupported glyphs
        # predictably rather than letting one profile character break export.
        return str(text).replace("\u2011", "-").replace("\u2022", "•").encode("cp1252", "replace").decode("cp1252")

    def new_page() -> None:
        nonlocal page, y
        page = doc.new_page(width=page_width, height=page_height)
        y = top

    def ensure_room(height: float) -> None:
        if y + height > page_height - bottom:
            new_page()

    def wrap(text: str, size: float, bold: bool = False, max_width: float | None = None) -> list[str]:
        text = clean(text).strip()
        if not text:
            return []
        font = fitz.Font("hebo" if bold else "helv")
        width = max_width or (page_width - left - right)
        lines: list[str] = []
        current = ""
        for word in text.split():
            if font.text_length(word, fontsize=size) > width:
                if current:
                    lines.append(current)
                    current = ""
                piece = ""
                for character in word:
                    if piece and font.text_length(piece + character, fontsize=size) > width:
                        lines.append(piece)
                        piece = character
                    else:
                        piece += character
                current = piece
                continue
            candidate = f"{current} {word}".strip()
            if current and font.text_length(candidate, fontsize=size) > width:
                lines.append(current)
                current = word
            else:
                current = candidate
        if current:
            lines.append(current)
        return lines

    def text_block(text: str, size: float = body_size, ink_color: tuple[float, float, float] = (0.20, 0.25, 0.33), bold: bool = False, gap: float = 2.5, align: int = 0) -> None:
        nonlocal y
        lines = wrap(text, size, bold)
        if not lines:
            return
        for index, line in enumerate(lines):
            ensure_room(size * 1.35 + (gap if index == len(lines) - 1 else 0))
            font_name = "hebo" if bold else "helv"
            font = fitz.Font(font_name)
            text_x = (page_width - font.text_length(line, fontsize=size)) / 2 if align == 1 else left
            page.insert_text((text_x, y + size), line, fontname=font_name, fontsize=size, color=ink_color)
            y += size * 1.35
        y += gap

    name = clean(getattr(user, "full_name", None) or "Candidate").strip()
    centered = template == "classic"
    name_size = 20 if template == "compact" else (22 if centered else 25)
    name_font = fitz.Font("hebo")
    while name_size > 14 and name_font.text_length(name, fontsize=name_size) > page_width - left - right:
        name_size -= 1
    name_width = name_font.text_length(name, fontsize=name_size)
    name_x = (page_width - name_width) / 2 if centered else left
    page.insert_text((name_x, y + name_size), name, fontname="hebo", fontsize=name_size, color=ink)
    y += name_size + 4
    target_role = (profile.target_role or "").strip()
    header_items = [item.strip() for item in (target_role, getattr(user, "email", None), getattr(profile, "phone", None), getattr(profile, "location", None), getattr(profile, "linkedin_url", None), getattr(profile, "github_url", None)) if isinstance(item, str) and item.strip()]
    for item in header_items:
        text_block(item, size=9 if template != "compact" else 8.3, ink_color=accent if item == target_role else (0.39, 0.44, 0.52), bold=(item == target_role), gap=1.2, align=1 if centered else 0)
    y += 4
    page.draw_line((left, y), (page_width - right, y), color=accent, width=2 if template == "modern" else 1.2)
    y += 10

    def section(title: str) -> None:
        nonlocal y
        ensure_room(25)
        y += 4 if template == "compact" else 7
        page.insert_text((left, y + 10), clean(title.upper()), fontname="hebo", fontsize=9.5 if template != "compact" else 8.8, color=accent)
        y += 14
        page.draw_line((left, y), (page_width - right, y), color=(0.83, 0.86, 0.90), width=0.55)
        y += 5

    def description(text: str) -> None:
        nonlocal y
        for source_line in text.splitlines():
            line = source_line.strip()
            if not line:
                continue
            bullet = bool(re.match(r"^(?:[-*•]|\d+[.)])\s+", line))
            if bullet:
                line = re.sub(r"^(?:[-*•]|\d+[.)])\s+", "", line)
            available_width = page_width - left - right - (12 if bullet else 0)
            lines = wrap(line, body_size, max_width=available_width)
            for index, wrapped in enumerate(lines):
                ensure_room(line_height + (2 if index == len(lines) - 1 else 0))
                prefix = "• " if bullet and index == 0 else ("  " if bullet else "")
                page.insert_text((left, y + body_size), prefix + wrapped, fontname="helv", fontsize=body_size, color=(0.20, 0.25, 0.33))
                y += line_height
            y += 2

    if summary:
        section("Profile Summary")
        description(summary)
    elif objective:
        section("Career Objective")
        description(objective)
    if skills:
        section("Skills")
        description("  ·  ".join(skills))
    if experience:
        section("Experience" if getattr(profile, "candidate_type", None) == "student_fresher" else "Professional Experience")
        for item in experience:
            title = " — ".join(part.strip() for part in (item.job_title or "", item.company_name or "") if part and part.strip())
            if title:
                text_block(title, size=body_size + 0.2, ink_color=ink, bold=True, gap=1)
            dates = " – ".join(str(value).strip() for value in (item.start_date, item.end_date or ("Present" if item.is_current else None)) if value and str(value).strip())
            if dates:
                text_block(dates, size=body_size - 0.5, ink_color=(0.39, 0.44, 0.52), gap=1)
            description((item.description or "").strip())
            y += 3
    if education:
        section("Education")
        for item in education:
            qualification = " — ".join(str(part).strip() for part in (item.degree, item.field_of_study) if part and str(part).strip())
            institution = (item.institution or "").strip()
            years = " – ".join(str(year) for year in (item.start_year, item.end_year or ("Present" if item.is_current else None)) if year)
            text_block(qualification or institution, size=body_size + 0.2, ink_color=ink, bold=True, gap=1)
            details = " · ".join(part for part in (institution, years) if part)
            if details and details not in (qualification, institution):
                text_block(details, size=body_size - 0.5, ink_color=(0.39, 0.44, 0.52), gap=1)
            if item.grade:
                text_block(f"Grade: {item.grade.strip()}", size=body_size - 0.5, gap=2)

    if projects:
        section("Projects")
        for project in projects:
            if not isinstance(project, dict):
                continue
            title = " — ".join(str(value).strip() for value in (project.get("name"), project.get("role")) if value and str(value).strip())
            if title:
                text_block(title, size=body_size + 0.2, ink_color=ink, bold=True, gap=1)
            technologies = project.get("technologies")
            if isinstance(technologies, list) and technologies:
                text_block("Technologies: " + ", ".join(str(value) for value in technologies if str(value).strip()), size=body_size - 0.2, gap=1)
            description(str(project.get("description") or ""))
            if project.get("url"):
                text_block(str(project["url"]), size=body_size - 0.3, ink_color=accent, gap=2)

    if certifications:
        section("Certifications")
        for certification in certifications:
            if not isinstance(certification, dict):
                continue
            label = " — ".join(str(value).strip() for value in (certification.get("name"), certification.get("issuer"), certification.get("issue_date")) if value and str(value).strip())
            if label:
                text_block(label, size=body_size, gap=2)

    for page_number, output_page in enumerate(doc, start=1):
        output_page.draw_line((left, page_height - 28), (page_width - right, page_height - 28), color=(0.87, 0.89, 0.92), width=0.5)
        output_page.insert_text((page_width - right - 48, page_height - 15), f"{page_number}", fontname="helv", fontsize=8, color=(0.43, 0.47, 0.54))
    content = doc.tobytes(garbage=4, deflate=True)
    doc.close()
    return content


def normalize_parsed_resume_data(parsed_data: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """Normalize parsed_data (or merged JSON) into (contact, sections) for export builders."""
    raw_contact = parsed_data.get("contact_info") if isinstance(parsed_data.get("contact_info"), dict) else {}
    contact = {
        "full_name": str(raw_contact.get("full_name") or "").strip(),
        "email": str(raw_contact.get("email") or "").strip(),
        "phone": str(raw_contact.get("phone") or "").strip(),
        "location": str(raw_contact.get("location") or "").strip(),
        "links": [str(u).strip() for u in (raw_contact.get("links") or []) if str(u).strip()],
    }

    skills = [str(s).strip() for s in (parsed_data.get("skills") or []) if str(s).strip()]

    experience: list[dict[str, Any]] = []
    for item in parsed_data.get("experience") or []:
        if isinstance(item, str):
            experience.append({"role": item.strip(), "company": "", "date_range": "", "bullets": []})
        elif isinstance(item, dict):
            role = str(item.get("role") or item.get("title") or item.get("job_title") or "").strip()
            company = str(item.get("company") or item.get("company_name") or "").strip()
            dates = str(item.get("date_range") or item.get("dates") or "").strip()
            raw_entry = str(item.get("raw_entry") or "").strip()
            if not role and raw_entry:
                role = raw_entry.splitlines()[0].strip()
            bullets = [str(b).strip() for b in (item.get("responsibilities") or item.get("bullets") or []) if str(b).strip()]
            experience.append({"role": role, "company": company, "date_range": dates, "bullets": bullets})

    education: list[dict[str, Any]] = []
    for item in parsed_data.get("education") or []:
        if isinstance(item, str):
            education.append({"degree": item.strip(), "institution": "", "year": ""})
        elif isinstance(item, dict):
            degree = str(item.get("degree") or item.get("degree_name") or "").strip()
            institution = str(item.get("institution") or item.get("university") or "").strip()
            year = str(item.get("graduation_year") or item.get("year") or "").strip()
            raw_entry = str(item.get("raw_entry") or "").strip()
            if not degree and raw_entry:
                degree = raw_entry
            education.append({"degree": degree, "institution": institution, "year": year})

    projects: list[dict[str, Any]] = []
    for item in parsed_data.get("structured_projects") or parsed_data.get("projects") or []:
        if isinstance(item, str):
            projects.append({"name": item.strip(), "tech": "", "bullets": []})
        elif isinstance(item, dict):
            name = str(item.get("name") or item.get("title") or "").strip()
            tech = item.get("technologies") or item.get("tech") or ""
            if isinstance(tech, list):
                tech = ", ".join(str(t).strip() for t in tech if str(t).strip())
            bullets = [str(b).strip() for b in (item.get("bullets") or []) if str(b).strip()]
            desc = str(item.get("description") or "").strip()
            if desc and not bullets:
                bullets = [desc]
            if name or bullets:
                projects.append({"name": name, "tech": str(tech).strip(), "bullets": bullets})

    certifications: list[str] = []
    for item in parsed_data.get("certifications") or []:
        if isinstance(item, str) and item.strip():
            certifications.append(item.strip())
        elif isinstance(item, dict):
            label = " — ".join(str(v).strip() for v in (item.get("name"), item.get("issuer"), item.get("issue_date")) if v and str(v).strip())
            if label:
                certifications.append(label)

    languages = [str(l).strip() for l in (parsed_data.get("languages") or []) if str(l).strip()]
    awards = [str(a).strip() for a in (parsed_data.get("awards") or []) if str(a).strip()]
    summary = str(parsed_data.get("summary") or "").strip()

    sections = {
        "summary": summary,
        "skills": skills,
        "experience": experience,
        "education": education,
        "projects": projects,
        "certifications": certifications,
        "languages": languages,
        "awards": awards,
    }
    return contact, sections


def build_resume_pdf_from_data(contact: dict[str, Any], sections: dict[str, Any], template: ResumeTemplate = "standard") -> bytes:
    """Render a clean, single-column, ATS-friendly PDF from normalized contact and section data."""
    if fitz is None:
        raise ValueError("PDF resume generation requires PyMuPDF (fitz) runtime support.")
    if template not in TEMPLATES:
        raise ValueError("Choose a supported resume layout.")

    has_content = bool(
        sections.get("summary")
        or sections.get("skills")
        or sections.get("experience")
        or sections.get("education")
        or sections.get("projects")
        or sections.get("certifications")
        or sections.get("awards")
    )
    if not has_content:
        raise ValueError("No structured resume sections are available to export.")

    style = TEMPLATES[template]
    accent_hex = style["accent"]
    ink_hex = style["ink"]

    def color(value: str) -> tuple[float, float, float]:
        return tuple(int(value[index:index + 2], 16) / 255 for index in (0, 2, 4))

    accent, ink = color(accent_hex), color(ink_hex)
    left = 42 if template == "compact" else 52
    right = 42 if template == "compact" else 52
    top = 40 if template == "compact" else 48
    bottom = 42
    page_width, page_height = fitz.paper_size("a4")
    body_size = 8.7 if template == "compact" else 9.4
    line_height = body_size * 1.42
    doc = fitz.open()
    page = doc.new_page(width=page_width, height=page_height)
    y = top

    def clean(text: Any) -> str:
        return str(text).replace("\u2011", "-").replace("\u2022", "•").encode("cp1252", "replace").decode("cp1252")

    def new_page() -> None:
        nonlocal page, y
        page = doc.new_page(width=page_width, height=page_height)
        y = top

    def ensure_room(height: float) -> None:
        if y + height > page_height - bottom:
            new_page()

    def wrap(text: str, size: float, bold: bool = False, max_width: float | None = None) -> list[str]:
        fontname = "hebo" if bold else "helv"
        limit = max_width or (page_width - left - right)
        lines: list[str] = []
        for raw_line in clean(text).splitlines() or [""]:
            words = raw_line.split()
            if not words:
                continue
            current = words[0]
            for word in words[1:]:
                candidate = f"{current} {word}"
                if fitz.get_text_length(candidate, fontname=fontname, fontsize=size) <= limit:
                    current = candidate
                else:
                    lines.append(current)
                    current = word
            lines.append(current)
        return lines

    def text_block(text: str, size: float = body_size, bold: bool = False, rgb: tuple[float, float, float] = (0.14, 0.17, 0.22), indent: float = 0, gap: float = 3, center: bool = False) -> None:
        nonlocal y
        fontname = "hebo" if bold else "helv"
        lines = wrap(text, size, bold, page_width - left - right - indent)
        for line in lines:
            ensure_room(size * 1.45)
            x = left + indent
            if center:
                width = fitz.get_text_length(line, fontname=fontname, fontsize=size)
                x = max(left, (page_width - width) / 2)
            page.insert_text((x, y + size), line, fontname=fontname, fontsize=size, color=rgb)
            y += size * 1.4
        y += gap

    def section(title: str) -> None:
        nonlocal y
        ensure_room(34)
        y += 8 if template == "compact" else 11
        page.insert_text((left, y + 10), clean(title.upper()), fontname="hebo", fontsize=10, color=accent)
        y += 14
        page.draw_line((left, y), (page_width - right, y), color=accent, width=0.9)
        y += 6

    full_name = contact.get("full_name") or "Candidate Resume"
    text_block(full_name, size=20 if template == "compact" else 22, bold=True, rgb=ink, gap=2, center=style["center"])
    contact_parts = [p for p in (contact.get("email"), contact.get("phone"), contact.get("location")) if p]
    if contact.get("links"):
        contact_parts.extend(contact["links"][:3])
    if contact_parts:
        text_block("  |  ".join(contact_parts), size=8.6, rgb=(0.35, 0.40, 0.48), gap=6, center=style["center"])

    if sections.get("summary"):
        section("Summary")
        text_block(sections["summary"], size=body_size, gap=4)

    if sections.get("skills"):
        section("Skills")
        text_block("  •  ".join(sections["skills"]), size=body_size, gap=4)

    if sections.get("experience"):
        section("Experience")
        for exp in sections["experience"]:
            heading_parts = [p for p in (exp.get("role"), exp.get("company")) if p]
            heading = " — ".join(heading_parts)
            if exp.get("date_range"):
                heading = f"{heading} ({exp['date_range']})" if heading else exp["date_range"]
            if heading:
                text_block(heading, size=body_size + 0.3, bold=True, rgb=ink, gap=2)
            for bullet in exp.get("bullets") or []:
                text_block(f"• {bullet}", size=body_size, indent=10, gap=1.5)
            y += 3

    if sections.get("projects"):
        section("Projects")
        for proj in sections["projects"]:
            heading = proj.get("name") or ""
            if proj.get("tech"):
                heading = f"{heading} ({proj['tech']})" if heading else proj["tech"]
            if heading:
                text_block(heading, size=body_size + 0.2, bold=True, rgb=ink, gap=1.5)
            for bullet in proj.get("bullets") or []:
                text_block(f"• {bullet}", size=body_size, indent=10, gap=1.5)

    if sections.get("education"):
        section("Education")
        for edu in sections["education"]:
            parts = [p for p in (edu.get("degree"), edu.get("institution"), edu.get("year")) if p]
            if parts:
                text_block(" — ".join(parts), size=body_size, gap=2)

    if sections.get("certifications"):
        section("Certifications")
        for cert in sections["certifications"]:
            text_block(f"• {cert}", size=body_size, indent=10, gap=1.5)

    if sections.get("awards"):
        section("Awards & Honors")
        for award in sections["awards"]:
            text_block(f"• {award}", size=body_size, indent=10, gap=1.5)

    if sections.get("languages"):
        section("Languages")
        text_block("  •  ".join(sections["languages"]), size=body_size, gap=3)

    for page_number, output_page in enumerate(doc, start=1):
        output_page.draw_line((left, page_height - 28), (page_width - right, page_height - 28), color=(0.87, 0.89, 0.92), width=0.5)
        output_page.insert_text((page_width - right - 48, page_height - 15), f"{page_number}", fontname="helv", fontsize=8, color=(0.43, 0.47, 0.54))
    content = doc.tobytes(garbage=4, deflate=True)
    doc.close()
    return content


def build_resume_docx_from_data(contact: dict[str, Any], sections: dict[str, Any], template: ResumeTemplate = "standard") -> bytes:
    """Render a styled DOCX from normalized contact and section data."""
    if template not in TEMPLATES:
        raise ValueError("Choose a supported resume layout.")
    document = Document()
    full_name = contact.get("full_name") or "Candidate Resume"
    document.add_heading(full_name, level=0)
    contact_parts = [p for p in (contact.get("email"), contact.get("phone"), contact.get("location")) if p] + list(contact.get("links") or [])[:3]
    if contact_parts:
        document.add_paragraph(" | ".join(contact_parts))
    if sections.get("summary"):
        document.add_heading("Summary", level=1)
        document.add_paragraph(sections["summary"])
    if sections.get("skills"):
        document.add_heading("Skills", level=1)
        document.add_paragraph(", ".join(sections["skills"]))
    if sections.get("experience"):
        document.add_heading("Experience", level=1)
        for exp in sections["experience"]:
            heading = " — ".join(p for p in (exp.get("role"), exp.get("company")) if p)
            if exp.get("date_range"):
                heading = f"{heading} ({exp['date_range']})" if heading else exp["date_range"]
            if heading:
                document.add_paragraph(heading).runs[0].bold = True
            for bullet in exp.get("bullets") or []:
                document.add_paragraph(bullet, style="List Bullet")
    if sections.get("projects"):
        document.add_heading("Projects", level=1)
        for proj in sections["projects"]:
            heading = proj.get("name") or ""
            if proj.get("tech"):
                heading = f"{heading} ({proj['tech']})"
            if heading:
                document.add_paragraph(heading).runs[0].bold = True
            for bullet in proj.get("bullets") or []:
                document.add_paragraph(bullet, style="List Bullet")
    if sections.get("education"):
        document.add_heading("Education", level=1)
        for edu in sections["education"]:
            parts = [p for p in (edu.get("degree"), edu.get("institution"), edu.get("year")) if p]
            if parts:
                document.add_paragraph(" — ".join(parts))
    if sections.get("certifications"):
        document.add_heading("Certifications", level=1)
        for cert in sections["certifications"]:
            document.add_paragraph(cert, style="List Bullet")
    if sections.get("awards"):
        document.add_heading("Awards & Honors", level=1)
        for award in sections["awards"]:
            document.add_paragraph(award, style="List Bullet")
    if sections.get("languages"):
        document.add_heading("Languages", level=1)
        document.add_paragraph(", ".join(sections["languages"]))
    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()


def safe_resume_filename(full_name: str, template: str = "standard", file_format: str = "pdf") -> str:
    stem = re.sub(r"[^A-Za-z0-9_-]+", "_", full_name).strip("_") or "candidate"
    template_suffix = template if template in TEMPLATES else "resume"
    extension = file_format if file_format in {"pdf", "docx"} else "docx"
    return f"{stem[:72]}_{template_suffix}_resume.{extension}"
