import fitz
import pytest

from app.services.resume_service import ResumeService


def _build_two_column_pdf() -> bytes:
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)

    # Left sidebar (x < 220)
    left_lines = [
        (40, 140, "CERTIFICATIONS"),
        (40, 160, "\uf0a7 AWS Certified Developer"),
        (40, 180, "\uf0a7 TensorFlow Developer Certificate"),
        (40, 220, "LANGUAGES"),
        (40, 240, "English, Hindi"),
        (40, 280, "TECHNICAL SKILLS"),
        (40, 300, "Python, FastAPI, PostgreSQL"),
    ]
    for x, y, txt in left_lines:
        page.insert_text((x, y), txt, fontsize=10)

    # Main right column (x >= 250)
    right_lines = [
        (260, 60, "Avery Chen"),
        (260, 80, "avery.chen@example.com | +1 555 234 5678"),
        (260, 100, "Bengaluru, Karnataka 560001"),
        (260, 120, "GitHub | LinkedIn"),
        (260, 155, "PROFILE"),
        (260, 175, "Backend engineer building resilient APIs and AI pipelines."),
        (260, 215, "WORK EXPERIENCE"),
        (260, 235, "Software Developer | Acme Corp | 2023 - Present"),
        (260, 255, "\uf0a7 Built low-latency FastAPI microservices"),
        (260, 275, "\uf0a7 Reduced database query count by 40%"),
        (260, 315, "PROJECTS"),
        (260, 335, "Smart Search | Python, FastAPI"),
        (260, 355, "\uf0a7 Indexed 1M+ documents with-"),
        (260, 375, "in sub-second latency."),
        (260, 415, "ACADEMIC QUALIFICATIONS"),
        (260, 435, "B.Tech Computer Science"),
        (260, 455, "State Institute of Technology, 2023"),
    ]
    for x, y, txt in right_lines:
        page.insert_text((x, y), txt, fontsize=10)

    # Real hyperlink annotations on "GitHub | LinkedIn"
    page.insert_link({"kind": fitz.LINK_URI, "from": fitz.Rect(260, 110, 305, 125), "uri": "https://github.com/averychen"})
    page.insert_link({"kind": fitz.LINK_URI, "from": fitz.Rect(310, 110, 365, 125), "uri": "https://linkedin.com/in/averychen"})

    data = doc.tobytes()
    doc.close()
    return data


def test_two_column_pdf_extraction_links_and_structured_parsing():
    pdf_bytes = _build_two_column_pdf()
    raw_text = ResumeService.extract_text(pdf_bytes, "application/pdf")
    parsed = ResumeService.parse_resume_text(raw_text)

    assert "\uf0a7" not in raw_text or parsed["experience"][0]["responsibilities"]
    assert parsed["contact_info"].get("full_name") == "Avery Chen"
    assert parsed["contact_info"].get("email") == "avery.chen@example.com"
    assert parsed["contact_info"].get("phone") == "+1 555 234 5678"
    assert parsed["contact_info"].get("location") == "Bengaluru, Karnataka 560001"
    assert "https://github.com/averychen" in parsed["contact_info"]["links"]
    assert "https://linkedin.com/in/averychen" in parsed["contact_info"]["links"]

    assert len(parsed["education"]) == 1
    assert "B.Tech Computer Science" in parsed["education"][0].get("degree", "")
    assert "State Institute of Technology" in parsed["education"][0].get("institution", "")
    assert parsed["education"][0]["graduation_year"] == 2023

    assert len(parsed["experience"]) == 1
    exp = parsed["experience"][0]
    assert exp["role"] == "Software Developer"
    assert exp["company"] == "Acme Corp"
    assert exp["date_range"] == "2023 - Present"
    assert len(exp["responsibilities"]) == 2
    assert not any("\uf0a7" in r for r in exp["responsibilities"])

    assert parsed["certifications"] == [
        "AWS Certified Developer",
        "TensorFlow Developer Certificate",
    ]
    assert parsed["languages"] == ["English", "Hindi"]
    assert any("within sub-second latency." in p for p in parsed["projects"])
    assert ResumeService.extraction_confidence(parsed, raw_text) >= 0.7


def test_parser_never_picks_heading_or_job_title_as_name_and_penalizes_bad_sections():
    raw_text = "\n".join([
        "Certifications",
        "Software Developer",
        "random.user@example.com",
        "Academic Qualifications",
        "Interests",
        "Reading books",
    ])
    parsed = ResumeService.parse_resume_text(raw_text)
    assert "full_name" not in parsed["contact_info"]
    assert "random.user@example.com" not in str(parsed["certifications"])
    confidence = ResumeService.extraction_confidence(parsed, raw_text)
    assert confidence < 0.5
