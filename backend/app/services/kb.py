import re

from sqlalchemy.orm import Session

from app.models import KBArticle
from app.schemas import KBArticleCreate

STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "how", "i",
    "in", "is", "it", "me", "my", "of", "on", "or", "our", "please", "search",
    "show", "tell", "the", "this", "to", "what", "why", "with", "check", "find",
    "fix", "help", "issue", "issues", "problem", "runbook", "guide", "kb",
    "knowledge", "base", "article", "articles", "docs", "about", "can", "you",
}


def _tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return [t for t in tokens if len(t) >= 2 and t not in STOP_WORDS]


def list_kb_articles(
    db: Session,
    *,
    query: str | None = None,
    category: str | None = None,
    limit: int = 25,
) -> list[KBArticle]:
    db_query = db.query(KBArticle)
    if category:
        db_query = db_query.filter(KBArticle.category == category.lower())
    articles = db_query.order_by(KBArticle.id.asc()).all()

    if not query or not query.strip():
        return articles[:limit]

    raw_q = query.strip().lower()
    terms = _tokenize(raw_q) or [raw_q]

    scored: list[tuple[int, KBArticle]] = []
    for article in articles:
        hay_title = article.title.lower()
        hay_tags = article.tags.lower()
        hay_summary = article.summary.lower()
        hay_content = article.content.lower()
        hay_cat = article.category.lower()

        score = 0
        if raw_q in hay_title:
            score += 10
        if raw_q in hay_summary or raw_q in hay_content:
            score += 5
        for term in terms:
            if term in hay_title:
                score += 6
            if term in hay_tags:
                score += 5
            if term in hay_cat:
                score += 4
            if term in hay_summary:
                score += 3
            if term in hay_content:
                score += 1

        if score > 0:
            scored.append((score, article))

    scored.sort(key=lambda pair: (-pair[0], pair[1].id))
    return [article for _, article in scored[:limit]]


def create_kb_article(db: Session, payload: KBArticleCreate) -> KBArticle:
    article = KBArticle(**payload.model_dump())
    db.add(article)
    db.commit()
    db.refresh(article)
    return article
