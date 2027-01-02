from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import TicketComment, User
from app.schemas import (
    TicketCommentCreate,
    TicketCommentOut,
    TicketCreate,
    TicketOut,
    TicketPriority,
    TicketStatus,
    TicketUpdate,
)
from app.security import get_optional_user, require_roles
from app.services import export as export_service
from app.services import tickets as ticket_service

router = APIRouter(prefix="/api/tickets", tags=["tickets"])


@router.get("/export")
def export_tickets_excel(
    ticket_status: TicketStatus | None = Query(default=None, alias="status"),
    priority: TicketPriority | None = Query(default=None),
    search: str | None = Query(default=None, max_length=200),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> Response:
    require_roles(current_user, {"admin", "lead"}, "export Excel ticket reports")
    tickets = ticket_service.list_tickets(
        db, status=ticket_status, priority=priority, search=search
    )
    workbook_bytes = export_service.build_tickets_workbook(
        tickets,
        status_filter=ticket_status.value if ticket_status else None,
        priority_filter=priority.value if priority else None,
        search_filter=search,
    )
    date_tag = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    filename = f"smartsupport-tickets-{date_tag}.xlsx"
    return Response(
        content=workbook_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("", response_model=list[TicketOut])
def list_tickets(
    ticket_status: TicketStatus | None = Query(default=None, alias="status"),
    priority: TicketPriority | None = Query(default=None),
    search: str | None = Query(default=None, max_length=200),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> list[TicketOut]:
    scoped_reporter = current_user.email if current_user and current_user.role == "customer" else None
    return ticket_service.list_tickets(
        db,
        status=ticket_status,
        priority=priority,
        search=search,
        reporter_email=scoped_reporter,
    )


@router.get("/{ticket_id}", response_model=TicketOut)
def get_ticket(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> TicketOut:
    ticket = ticket_service.get_ticket(db, ticket_id)
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    if current_user and current_user.role == "customer":
        if (ticket.reporter_email or "").lower() != current_user.email.lower():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Customers can only view their own tickets",
            )
    return ticket


@router.post("", response_model=TicketOut, status_code=status.HTTP_201_CREATED)
def create_ticket(
    payload: TicketCreate,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> TicketOut:
    if current_user and current_user.role == "customer":
        payload = payload.model_copy(
            update={
                "status": "open",
                "assignee": "Unassigned",
                "reporter_email": current_user.email.lower(),
            }
        )
    elif payload.reporter_email:
        payload = payload.model_copy(update={"reporter_email": payload.reporter_email.strip().lower()})
    return ticket_service.create_ticket(db, payload)


@router.patch("/{ticket_id}", response_model=TicketOut)
def update_ticket(
    ticket_id: int,
    payload: TicketUpdate,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> TicketOut:
    require_roles(current_user, {"admin", "lead", "agent"}, "update tickets")
    ticket = ticket_service.update_ticket(db, ticket_id, payload)
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    return ticket


@router.delete("/{ticket_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_ticket(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> Response:
    require_roles(current_user, {"admin"}, "delete tickets")
    deleted = ticket_service.delete_ticket(db, ticket_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{ticket_id}/comments", response_model=list[TicketCommentOut])
def list_ticket_comments(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> list[TicketComment]:
    ticket = ticket_service.get_ticket(db, ticket_id)
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    query = db.query(TicketComment).filter(TicketComment.ticket_id == ticket_id)
    if current_user and current_user.role == "customer":
        if (ticket.reporter_email or "").lower() != current_user.email.lower():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Customers can only view comments on their own tickets",
            )
        query = query.filter(TicketComment.is_internal.is_(False))
    return query.order_by(TicketComment.created_at.asc(), TicketComment.id.asc()).all()


@router.post("/{ticket_id}/comments", response_model=TicketCommentOut, status_code=status.HTTP_201_CREATED)
def add_ticket_comment(
    ticket_id: int,
    payload: TicketCommentCreate,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> TicketComment:
    ticket = ticket_service.get_ticket(db, ticket_id)
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    clean_body = payload.body.strip()
    if not clean_body:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Comment text cannot be empty",
        )
    if current_user and current_user.role == "customer":
        if (ticket.reporter_email or "").lower() != current_user.email.lower():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Customers can only reply on their own tickets",
            )
        author_name = current_user.name
        author_role = "customer"
        is_internal = False  # Customers can never create private staff notes
    elif current_user:
        author_name = current_user.name
        author_role = current_user.role
        is_internal = bool(payload.is_internal)
    else:
        author_name = payload.author_name.strip() or "Support Team"
        author_role = "agent"
        is_internal = bool(payload.is_internal)

    comment = TicketComment(
        ticket_id=ticket_id,
        author_name=author_name,
        author_role=author_role,
        body=clean_body,
        is_internal=is_internal,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment
