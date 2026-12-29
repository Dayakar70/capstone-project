from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.schemas import HealthOut

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health", response_model=HealthOut)
def health_check(request: Request, db: Session = Depends(get_db)) -> HealthOut:
    settings = get_settings()
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "error"

    agent = getattr(request.app.state, "agent", None)
    return HealthOut(
        status="ok" if db_status == "ok" else "degraded",
        database=db_status,
        llm_provider=agent.provider if agent else settings.effective_provider,
        memory_backend=agent.memory_backend if agent else "memory",
        version=settings.app_version,
    )
