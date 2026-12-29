from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ChatThread, KBArticle, Ticket
from app.schemas import MetricsOut

router = APIRouter(prefix="/api/metrics", tags=["metrics"])


@router.get("", response_model=MetricsOut)
def get_metrics(request: Request, db: Session = Depends(get_db)) -> MetricsOut:
    agent = getattr(request.app.state, "agent", None)
    return MetricsOut(
        total_tickets=db.query(Ticket.id).count(),
        open_tickets=db.query(Ticket.id).filter(Ticket.status == "open").count(),
        in_progress_tickets=db.query(Ticket.id).filter(Ticket.status == "in_progress").count(),
        resolved_tickets=db.query(Ticket.id).filter(Ticket.status.in_(["resolved", "closed"])).count(),
        critical_tickets=db.query(Ticket.id)
        .filter(Ticket.priority == "critical", Ticket.status.in_(["open", "in_progress"]))
        .count(),
        kb_articles=db.query(KBArticle.id).count(),
        chat_threads=db.query(ChatThread.id).count(),
        llm_provider=agent.provider if agent else "demo",
        memory_backend=agent.memory_backend if agent else "memory",
    )
