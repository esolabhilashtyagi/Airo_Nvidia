"""Abstract storage interface for uploaded resume files and local filesystem implementation."""

from abc import ABC, abstractmethod
from pathlib import Path
import aiofiles
from fastapi import HTTPException

from app.core.config import settings


class ResumeFileStore(ABC):
    """Storage abstraction for uploaded resume binaries."""

    @abstractmethod
    async def save(self, filename: str, content: bytes) -> str:
        """Persist resume bytes and return an opaque storage reference (path or key)."""

    @abstractmethod
    async def read(self, storage_ref: str) -> bytes:
        """Read resume bytes for the given storage reference, raising HTTP 410 if missing."""

    @abstractmethod
    async def delete(self, storage_ref: str) -> None:
        """Delete resume bytes for the given storage reference if present."""


class LocalFilesystemResumeStore(ResumeFileStore):
    """Default local filesystem implementation backed by settings.UPLOAD_DIR."""

    @staticmethod
    def storage_root() -> Path:
        root = Path(settings.UPLOAD_DIR).expanduser().resolve()
        root.mkdir(parents=True, exist_ok=True)
        return root

    @classmethod
    def resolve_path(cls, path_value: str) -> Path:
        root = cls.storage_root()
        path = Path(path_value).expanduser().resolve()
        if not path.is_relative_to(root):
            raise HTTPException(status_code=500, detail="Stored resume path is invalid.")
        return path

    async def save(self, filename: str, content: bytes) -> str:
        storage_path = self.storage_root() / filename
        async with aiofiles.open(storage_path, "wb") as stored_file:
            await stored_file.write(content)
        return str(storage_path)

    async def read(self, storage_ref: str) -> bytes:
        path = self.resolve_path(storage_ref)
        if not path.is_file():
            raise HTTPException(
                status_code=410,
                detail="The original resume file is no longer available for extraction.",
            )
        async with aiofiles.open(path, "rb") as stored_file:
            return await stored_file.read()

    async def delete(self, storage_ref: str) -> None:
        path = self.resolve_path(storage_ref)
        path.unlink(missing_ok=True)
