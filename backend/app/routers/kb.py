from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import KBArticle, User
from app.schemas import KBArticleCreate, KBArticleOut, KBArticleUpdate
from app.security import get_optional_user, require_roles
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
def create_article(
    payload: KBArticleCreate,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> KBArticleOut:
    require_roles(current_user, {"admin", "lead"}, "create knowledge base runbooks")
    try:
        return kb_service.create_kb_article(db, payload)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Article with slug '{payload.slug}' already exists.",
        ) from exc


@router.patch("/{article_id}", response_model=KBArticleOut)
def update_article(
    article_id: int,
    payload: KBArticleUpdate,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> KBArticleOut:
    require_roles(current_user, {"admin", "lead"}, "edit knowledge base runbooks")
    article = db.query(KBArticle).filter(KBArticle.id == article_id).first()
    if not article:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Runbook not found")
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(article, key, value)
    db.commit()
    db.refresh(article)
    return article


@router.delete("/{article_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_article(
    article_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> Response:
    require_roles(current_user, {"admin"}, "delete knowledge base runbooks")
    article = db.query(KBArticle).filter(KBArticle.id == article_id).first()
    if not article:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Runbook not found")
    db.delete(article)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
