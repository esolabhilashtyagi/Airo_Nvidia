#!/usr/bin/env python3
"""Seed synthetic demo data into an isolated *_pytest database only.

Never run against a production or non-test database. Requires SEED_ALLOWED_DB
to match the target database name and the database name to end with '_pytest'.
"""

from __future__ import annotations

import asyncio
import os
import sys
import uuid
from pathlib import Path
from urllib.parse import urlparse

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import select  # noqa: E402
from app.core.database import AsyncSessionLocal  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.models.candidate import CandidateProfile, Education, ProfessionalExperience  # noqa: E402
from app.models.taxonomy import Industry  # noqa: E402
from app.models.module import (  # noqa: E402
    CandidateModuleProgress,
    Lesson,
    Module,
    ModuleProgressStatus,
    Roadmap,
    RoadmapTask,
)
from app.models.user import User, UserRole  # noqa: E402


def validate_seed_target(database_url: str, allowed_db: str | None) -> str:
    """Validate that seeding targets only an explicitly allowed *_pytest database."""
    if not database_url:
        raise RuntimeError("DATABASE_URL must be set.")
    parsed = urlparse(database_url)
    db_name = parsed.path.lstrip("/")
    if not db_name.endswith("_pytest"):
        raise RuntimeError(f"Refusing to seed non-test database '{db_name}'. Must end with '_pytest'.")
    if not allowed_db or allowed_db != db_name:
        raise RuntimeError(
            f"Refusing to seed '{db_name}': SEED_ALLOWED_DB ('{allowed_db}') must match '{db_name}'."
        )
    return db_name


async def seed_demo_data() -> None:
    db_url = os.environ.get("DATABASE_URL", "")
    allowed_db = os.environ.get("SEED_ALLOWED_DB")
    db_name = validate_seed_target(db_url, allowed_db)
    print(f"Seeding synthetic demo data into isolated test DB: {db_name}")

    demo_email = "zz_demo_candidate@example.com"
    demo_password = "ZzDemoPassword123!"

    async with AsyncSessionLocal() as db:
        industry = await db.scalar(select(Industry).where(Industry.slug == "information-technology"))
        if industry is None:
            industry = Industry(
                id=uuid.uuid4(),
                name="Information Technology",
                slug="information-technology",
                description="Software engineering, AI, and cloud systems.",
                is_active=True,
            )
            db.add(industry)
            await db.flush()

        user = await db.scalar(select(User).where(User.email == demo_email))
        if user is None:
            user = User(
                id=uuid.uuid4(),
                email=demo_email,
                full_name="Asha Demo Candidate",
                hashed_password=hash_password(demo_password),
                role=UserRole.CANDIDATE,
                is_active=True,
            )
            db.add(user)
            await db.flush()

        profile = await db.scalar(select(CandidateProfile).where(CandidateProfile.user_id == user.id))
        if profile is None:
            profile = CandidateProfile(
                id=uuid.uuid4(),
                user_id=user.id,
                industry_id=industry.id,
                candidate_type="student_fresher",
                sub_category="recent_graduate",
                target_role="Associate AI Engineer",
                total_experience_months=6,
                relevant_experience_months=6,
                key_skills=["Python", "FastAPI", "RAG", "Vector Databases", "Docker"],
                career_goals="Build reliable, production-grade AI retrieval and evaluation systems.",
                onboarding_completed=True,
                onboarding_step=7,
                interview_rounds_preferred=["Technical", "System Design", "Behavioral"],
            )
            db.add(profile)
            await db.flush()

            db.add(
                Education(
                    id=uuid.uuid4(),
                    candidate_profile_id=profile.id,
                    degree="B.Tech",
                    field_of_study="Computer Science",
                    institution="Example Institute of Technology",
                    start_year=2022,
                    end_year=2026,
                    is_current=False,
                )
            )
            db.add(
                ProfessionalExperience(
                    id=uuid.uuid4(),
                    candidate_profile_id=profile.id,
                    company_name="Example AI Labs",
                    job_title="AI Engineering Intern",
                    start_date="May 2025",
                    end_date="Oct 2025",
                    is_current=False,
                    description="Built a FastAPI + pgvector retrieval service with automated evaluation.",
                )
            )

        module = await db.scalar(
            select(Module).where(Module.title == "RAG & Evaluation Foundations", Module.industry_id == industry.id)
        )
        if module is None:
            module = Module(
                id=uuid.uuid4(),
                industry_id=industry.id,
                title="RAG & Evaluation Foundations",
                description="Chunking, hybrid search, citation grounding, and retrieval metrics.",
                difficulty="Intermediate",
                duration_minutes=90,
                order_index=1,
                is_published=True,
                is_archived=False,
            )
            db.add(module)
            await db.flush()

            lesson = Lesson(
                id=uuid.uuid4(),
                module_id=module.id,
                title="Hybrid Retrieval & Reranking",
                content="Combine BM25 lexical matching with dense vector similarity and reciprocal rank fusion.",
                duration_minutes=30,
                order_index=1,
                is_archived=False,
            )
            db.add(lesson)
            await db.flush()

            db.add(
                CandidateModuleProgress(
                    id=uuid.uuid4(),
                    candidate_profile_id=profile.id,
                    module_id=module.id,
                    status=ModuleProgressStatus.IN_PROGRESS,
                    completion_percentage=50.0,
                )
            )

        roadmap = await db.scalar(select(Roadmap).where(Roadmap.candidate_profile_id == profile.id))
        if roadmap is None:
            roadmap = Roadmap(
                id=uuid.uuid4(),
                candidate_profile_id=profile.id,
                title="Associate AI Engineer Preparation Plan",
                description="Structured milestones from your saved profile and published modules.",
                status="active",
            )
            db.add(roadmap)
            await db.flush()

            db.add_all([
                RoadmapTask(
                    id=uuid.uuid4(),
                    roadmap_id=roadmap.id,
                    title="RAG & Evaluation Foundations",
                    description="Complete hybrid retrieval and groundedness metrics.",
                    module_id=module.id,
                    order_index=1,
                    is_completed=True,
                ),
                RoadmapTask(
                    id=uuid.uuid4(),
                    roadmap_id=roadmap.id,
                    title="FastAPI Service Reliability & Testing",
                    description="Practice async SQLAlchemy patterns and API error contracts.",
                    module_id=None,
                    order_index=2,
                    is_completed=False,
                ),
                RoadmapTask(
                    id=uuid.uuid4(),
                    roadmap_id=roadmap.id,
                    title="System Design Mock Interview",
                    description="Run a timed 5-question mock interview on AI system architecture.",
                    module_id=None,
                    order_index=3,
                    is_completed=False,
                ),
            ])

        await db.commit()
        print("Synthetic demo seed complete (zz_demo_candidate@example.com).")


if __name__ == "__main__":
    asyncio.run(seed_demo_data())
