import os
from dataclasses import dataclass

from fastapi import HTTPException, status


@dataclass(frozen=True)
class Settings:
    supabase_url: str | None
    supabase_anon_key: str | None
    membership_schema: str
    cors_allowed_origins: tuple[str, ...]

    @classmethod
    def from_environment(cls) -> "Settings":
        membership_schema = os.getenv("SUPABASE_MEMBERSHIP_SCHEMA", "legacy").strip().lower()
        if membership_schema not in {"legacy", "current"}:
            raise RuntimeError("SUPABASE_MEMBERSHIP_SCHEMA must be 'legacy' or 'current'")

        origins = os.getenv(
            "CORS_ALLOWED_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000",
        )
        return cls(
            supabase_url=os.getenv("SUPABASE_URL", "").strip().rstrip("/") or None,
            supabase_anon_key=os.getenv("SUPABASE_ANON_KEY", "").strip() or None,
            membership_schema=membership_schema,
            cors_allowed_origins=tuple(origin.strip() for origin in origins.split(",") if origin.strip()),
        )

    def supabase_credentials(self) -> tuple[str, str]:
        if not self.supabase_url or not self.supabase_anon_key:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Supabase is not configured for the API",
            )
        return self.supabase_url, self.supabase_anon_key


def get_settings() -> Settings:
    return Settings.from_environment()


def require_current_schema() -> None:
    if get_settings().membership_schema != "current":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This endpoint requires the current local schema",
        )
