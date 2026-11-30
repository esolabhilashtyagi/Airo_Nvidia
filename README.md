# Candidate Dashboard AAIRO

**Industry-Independent AI-Powered Career Preparation & Assessment Platform**

Candidate Dashboard AAIRO is a full-stack career preparation workspace for students, recent graduates, and working professionals. It unifies candidate onboarding, two-column resume intelligence and export, a centralized Question Bank, timed assessments, scalable learning modules, an interactive Career Coach & roadmap, and conversational mock interviews.

---

## Architecture

```mermaid
flowchart LR
  UI["React 19 + TypeScript + Vite<br/>Tailwind CSS · Recharts · Vitest"] -->|REST /api/v1| API["FastAPI + Pydantic v2<br/>JWT RBAC · Rate Limiter"]
  API -->|SQLAlchemy 2.0 Async| DB[("PostgreSQL 16<br/>Alembic Migrations")]
  API -->|PyMuPDF · python-docx · ReportLab| DOCS["Resume Parser &<br/>PDF / DOCX Export"]
  API -->|Modular AI Layer| AI["NVIDIA NIM / Google Gemini<br/>(Honest Offline Fallback)"]
  API -->|Curated Search| EXT["OpenAlex API &<br/>YouTube Data API v3"]
```

---

## Core Modules

1. **Authentication & RBAC (`/login`, `/register`, `/settings`)** — JWT access + refresh tokens, `bcrypt` password hashing, role isolation (`candidate`, `content_manager`, `administrator`), and brute-force attempt tracking.
2. **Candidate Profile (`/profile`, `/onboarding`)** — Multi-step onboarding, deduplicated header & target-role chips, editor links for empty sections, and one-click standard PDF resume export.
3. **Resume Studio (`/resume`, `/resume/:id`)** — Two-column PDF reading order + link annotation extraction, validated extraction confidence indicator, grounded enhancement suggestions, and **Merge Preview** with PDF/DOCX export (`/resumes/{id}/export`, `/resumes/{id}/refined-export`).
4. **Overview & Analytics (`/dashboard`)** — Interview Readiness score, Learning Progress joined with published/non-archived modules, Latest Resume source filename & date, Biggest Drag insight, and Recharts visualizations.
5. **Learning Modules (`/modules`)** — Server-side debounced search (`q`, `status`, `limit/offset` pagination), no auto-selection on load, user-scoped `localStorage`, and dynamic 3–8 subtopic topic exploration.
6. **AI Career Coach & Roadmap (`/coach`)** — Interactive vertical milestone stepper, optimistic task toggles with 5-second Undo & rollback, lazy curated resources (`GET /coach/resources`), staleness detection (`is_stale`), pace tracker, checklist copy, and print layout.
7. **Timed Assessments (`/testing`)** — 2-column sticky setup, profile prefill, `Questions` default `10`, Interview round selector with `Other…`, live pace & total marks summary, and autosaved timed attempts.
8. **Question Bank & Mock Interviews (`/question-bank`, `/interviews`)** — `?q=` URL-persisted search, hidden answer keys until submission, and conversational mock interviews with structured feedback.

---

## Local Development & Verification

### 1. Isolated Test Database & Migrations

Alembic is guarded by `backend/app/core/alembic_target.py` and `scripts/migrate_test_db.sh` so migrations only run against an explicitly allowed `*_pytest` database:

```bash
./scripts/migrate_test_db.sh
```

### 2. Optional Synthetic Demo Seed

`scripts/seed_demo_data.py` is strictly guarded by `validate_seed_target` and requires `SEED_ALLOWED_DB` to match a `*_pytest` database name:

```bash
DATABASE_URL="postgresql+asyncpg://aairo_user:aairo_secure_password@localhost:5432/aairo_phase4_pytest" \
SEED_ALLOWED_DB="aairo_phase4_pytest" \
./backend/venv/bin/python scripts/seed_demo_data.py
```

See [docs/DEMO.md](docs/DEMO.md) for the live demo walkthrough and [docs/PRESENTATION_OUTLINE.md](docs/PRESENTATION_OUTLINE.md) / [docs/AAIRO_Candidate_Dashboard_Presentation.pptx](docs/AAIRO_Candidate_Dashboard_Presentation.pptx) for the presentation deck.

### 3. Running Tests & Checks

```bash
# Backend (isolated *_pytest database, AI keys blank)
cd backend
DATABASE_URL="postgresql+asyncpg://aairo_user:aairo_secure_password@localhost:5432/aairo_phase4_pytest" \
DATABASE_URL_SYNC="postgresql://aairo_user:aairo_secure_password@localhost:5432/aairo_phase4_pytest" \
GEMINI_API_KEY="" NVIDIA_API_KEY="" \
./venv/bin/pytest tests -q

# Frontend (24 test files / 64 tests passing, TypeScript + Vite build, oxlint 0 errors)
cd frontend
npm ci
npm test -- --run
npm run build
npx oxlint
```
