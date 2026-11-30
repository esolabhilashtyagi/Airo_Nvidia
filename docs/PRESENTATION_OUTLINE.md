# Candidate Dashboard AAIRO — Presentation Outline

## Slide 1: Problem & Vision
- Candidates preparing for technical and domain interviews juggle disconnected tools: static resume templates, generic question lists, and ungrounded chatbots.
- **AAIRO** unifies profile intelligence, deterministic ATS/readiness scoring, curated question banks, timed assessments, mock interviews, and a grounded AI Career Coach in one workspace.

## Slide 2: System Architecture
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Recharts.
- **Backend**: FastAPI, SQLAlchemy 2.0 (Async), Alembic, Pydantic v2, PostgreSQL 16.
- **Document & Export Pipeline**: PyMuPDF (two-column reading order + link annotations), `python-docx`, ReportLab/PDF export.
- **AI & External Grounding**: Modular provider layer (NVIDIA NIM / Google Gemini) with strict Pydantic validation, explicit `ai_status` provenance, and OpenAlex + YouTube Data API v3 resource ranking.

## Slide 3: Honest & Grounded Intelligence
- Self-reported skills are kept separate from assessed evidence.
- When AI providers are unavailable or unconfigured, the system surfaces honest rule-based summaries and `ai_status` badges instead of fabricating scores or provider output.
- Resume Merge Preview lets candidates inspect and selectively export accepted enhancements to PDF/DOCX without mutating their original upload.

## Slide 4: Interactive Learning & Coaching
- **Learning Modules**: Scalable server-side search/pagination, user-scoped browser state, and dynamic 3–8 subtopic topic exploration.
- **Career Coach**: Interactive vertical roadmap stepper, optimistic progress toggles with 5s Undo, lazy resource loading, pace tracking, print/checklist export, and staleness detection (`is_stale`).

## Slide 5: Timed Assessments & Quality Engineering
- **Testing & Question Bank**: Profile-prefilled 2-column setup with live pace/marks calculations, URL-persisted filters, and server-side answer-key protection until submission.
- **Engineering Rigor**: Isolated `*_pytest` database guardrails in Alembic and seed scripts, full backend (`pytest`) and frontend (`vitest` + `tsc` + `vite build` + `oxlint`) verification.
