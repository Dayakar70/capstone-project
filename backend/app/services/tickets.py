from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models import Ticket
from app.schemas import TicketCreate, TicketUpdate


def list_tickets(
    db: Session,
    *,
    status: str | None = None,
    priority: str | None = None,
    search: str | None = None,
    reporter_email: str | None = None,
    limit: int = 100,
) -> list[Ticket]:
    query = db.query(Ticket)
    if status:
        query = query.filter(Ticket.status == status)
    if priority:
        query = query.filter(Ticket.priority == priority)
    if reporter_email:
        query = query.filter(Ticket.reporter_email == reporter_email.strip().lower())
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Ticket.title.ilike(pattern),
                Ticket.description.ilike(pattern),
                Ticket.category.ilike(pattern),
                Ticket.assignee.ilike(pattern),
            )
        )
    return query.order_by(Ticket.updated_at.desc(), Ticket.id.desc()).limit(limit).all()


def get_ticket(db: Session, ticket_id: int) -> Ticket | None:
    return db.query(Ticket).filter(Ticket.id == ticket_id).first()


def create_ticket(db: Session, payload: TicketCreate) -> Ticket:
    ticket = Ticket(**payload.model_dump())
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    return ticket


def update_ticket(db: Session, ticket_id: int, payload: TicketUpdate) -> Ticket | None:
    ticket = get_ticket(db, ticket_id)
    if not ticket:
        return None
    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(ticket, field, value)
    db.commit()
    db.refresh(ticket)
    return ticket


def delete_ticket(db: Session, ticket_id: int) -> bool:
    ticket = get_ticket(db, ticket_id)
    if not ticket:
        return False
    db.delete(ticket)
    db.commit()
    return True
