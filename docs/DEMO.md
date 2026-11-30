# Candidate Dashboard AAIRO — Live Demo Guide

## 1. Prerequisites & Isolated Demo Database

1. Start PostgreSQL 16 and ensure the isolated test database (`aairo_phase4_pytest`) is migrated:
   ```bash
   ./scripts/migrate_test_db.sh
   ```
2. Seed synthetic demo data (strictly guarded to `*_pytest` databases):
   ```bash
   DATABASE_URL="postgresql+asyncpg://aairo_user:aairo_secure_password@localhost:5432/aairo_phase4_pytest" \
   SEED_ALLOWED_DB="aairo_phase4_pytest" \
   ./backend/venv/bin/python scripts/seed_demo_data.py
   ```
   - Demo candidate: `zz_demo_candidate@example.com` / `ZzDemoPassword123!`
3. Start the backend and frontend:
   ```bash
   # Terminal 1 (Backend)
   cd backend && DATABASE_URL="postgresql+asyncpg://aairo_user:aairo_secure_password@localhost:5432/aairo_phase4_pytest" ./venv/bin/uvicorn app.main:app --reload --port 8000

   # Terminal 2 (Frontend)
   cd frontend && npm run dev
   ```

## 2. 5-Minute Walkthrough Script

1. **Sign In & Overview (`/dashboard`)**
   - Sign in with `zz_demo_candidate@example.com`.
   - Highlight the **Interview Readiness** score, **Learning Progress** bar (joined with published modules), **Latest Resume** source filename & timestamp, **Biggest Drag** insight, and **Readiness vs. Learning** charts.
2. **Candidate Profile & Resume Studio (`/profile`, `/resume`)**
   - Show the deduplicated profile header (name, email, target role, stage chips) and one-click **Download PDF**.
   - Open a parsed resume to show two-column PDF extraction ordering, confidence indicator, and **Merge Preview** + PDF/DOCX export (`/resumes/{id}/export` and `/resumes/{id}/refined-export`).
3. **Learning Modules (`/modules`)**
   - Show server-backed debounced search (`q`, `status`, `limit/offset` pagination) and zero auto-selection on initial load.
   - Explore a topic dynamically (3–8 subtopics, no artificial count dropdown) and mark a lesson complete.
4. **AI Career Coach & Interactive Roadmap (`/coach`)**
   - Show **Skill analysis** with honest `Rule-based summary` vs `AI-assisted summary` provenance.
   - Walk through the **Interactive Roadmap Stepper**: toggle a step optimistically (with 5s **Undo** toast), filter (`All` / `To do` / `Done`), click **Ask coach** to pre-fill the chat input, and load lazy **Curated resources** (up to 3 videos + 3 articles).
5. **Timed Assessments & Question Bank (`/testing`, `/question-bank`)**
   - Show the 2-column sticky **Configure your assessment** workspace: profile prefill, `Questions` defaulting to `10`, Interview round selector with `Other…`, live pace & total marks summary, and missing-fields helper.
   - Open `/question-bank?q=RAG` to demonstrate URL-persisted search and hidden answer keys until submission.
