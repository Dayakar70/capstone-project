from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import KBArticleCreate, KBArticleOut
from app.services import kb as kb_service

router = APIRouter(prefix="/api/kb", tags=["knowledge-base"])


@router.get("", response_model=list[KBArticleOut])
def search_articles(
    q: str | None = Query(default=None, max_length=200),
    category: str | None = Query(default=None, max_length=60),
    db: Session = Depends(get_db),
) -> list[KBArticleOut]:
    return kb_service.list_kb_articles(db, query=q, category=category)


@router.post("", response_model=KBArticleOut, status_code=status.HTTP_201_CREATED)
def create_article(payload: KBArticleCreate, db: Session = Depends(get_db)) -> KBArticleOut:
    try:
        return kb_service.create_kb_article(db, payload)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Article with slug '{payload.slug}' already exists.",
        ) from exc
