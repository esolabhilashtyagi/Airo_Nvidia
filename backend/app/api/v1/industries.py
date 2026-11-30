import hashlib
import json
import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_async_db
from app.models.taxonomy import Industry
from app.schemas.common import APIResponse
from app.schemas.taxonomy import IndustryResponse

router = APIRouter(prefix="/industries", tags=["Industries & Roles"])


@router.get("", response_model=APIResponse[List[IndustryResponse]])
async def list_industries(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_async_db),
):
    query = (
        select(Industry)
        .where(Industry.is_active == True)
        .options(
            selectinload(Industry.categories),
            selectinload(Industry.job_roles)
        )
        .order_by(Industry.name.asc())
    )
    result = await db.execute(query)
    industries = result.scalars().all()
    output = [IndustryResponse.model_validate(ind) for ind in industries]
    payload = APIResponse(data=output, message="Industries listed successfully")
    encoded = jsonable_encoder(payload)
    digest = hashlib.sha256(
        json.dumps(encoded["data"], sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()[:16]
    etag = f'W/"{digest}"'
    cache_headers = {
        "Cache-Control": "private, max-age=300",
        "ETag": etag,
    }
    if_none_match = request.headers.get("if-none-match")
    if if_none_match and etag in {tag.strip() for tag in if_none_match.split(",")}:
        return Response(status_code=status.HTTP_304_NOT_MODIFIED, headers=cache_headers)
    response.headers.update(cache_headers)
    return payload


@router.get("/{industry_id}", response_model=APIResponse[IndustryResponse])
async def get_industry_detail(
    industry_id: uuid.UUID,
    db: AsyncSession = Depends(get_async_db)
):
    query = (
        select(Industry)
        .where(Industry.id == industry_id)
        .options(
            selectinload(Industry.categories),
            selectinload(Industry.job_roles)
        )
    )
    result = await db.execute(query)
    ind = result.scalar_one_or_none()
    if not ind:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Industry not found")
    return APIResponse(data=IndustryResponse.model_validate(ind), message="Industry details retrieved")
