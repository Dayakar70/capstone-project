import json
from collections.abc import Callable
from contextlib import contextmanager
from typing import Literal

from langchain_core.tools import tool
from sqlalchemy.orm import Session

from app.schemas import TicketCreate, TicketUpdate
from app.services import kb as kb_service
from app.services import tickets as ticket_service


def build_tools(session_factory: Callable[[], Session]):
    """Create the two LangGraph tools bound to the supplied DB session factory."""

    @contextmanager
    def _session():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    @tool
    def search_knowledge_base(query: str, category: str | None = None) -> str:
        """Search SmartSupport internal runbooks and troubleshooting articles in PostgreSQL.

        Args:
            query: Keywords describing the technical issue, error, or topic.
            category: Optional category filter (database, network, infrastructure, security, cloud, access).
        """
        with _session() as db:
            articles = kb_service.list_kb_articles(db, query=query, category=category, limit=3)
            if not articles:
                return json.dumps(
                    {
                        "count": 0,
                        "query": query,
                        "results": [],
                        "message": f"No knowledge base articles matched '{query}'.",
                    }
                )
            return json.dumps(
                {
                    "count": len(articles),
                    "query": query,
                    "results": [
                        {
                            "id": a.id,
                            "slug": a.slug,
                            "title": a.title,
                            "category": a.category,
                            "summary": a.summary,
                            "content": a.content,
                        }
                        for a in articles
                    ],
                }
            )

    @tool
    def manage_tickets(
        action: Literal["list", "get", "create", "update"],
        ticket_id: int | None = None,
        title: str | None = None,
        description: str | None = None,
        status: Literal["open", "in_progress", "resolved", "closed"] | None = None,
        priority: Literal["low", "medium", "high", "critical"] | None = None,
        category: str | None = None,
        assignee: str | None = None,
        search: str | None = None,
    ) -> str:
        """List, inspect, create, or update support tickets stored in PostgreSQL.

        Args:
            action: One of 'list', 'get', 'create', or 'update'.
            ticket_id: Ticket ID required for 'get' and 'update'.
            title: Ticket title (required for 'create').
            description: Ticket details or troubleshooting notes.
            status: Ticket status ('open', 'in_progress', 'resolved', 'closed').
            priority: Ticket priority ('low', 'medium', 'high', 'critical').
            category: Ticket category (e.g., database, network, security, infrastructure, cloud, access).
            assignee: Team member assigned to handle the ticket.
            search: Keyword filter used when listing tickets.
        """
        with _session() as db:
            if action == "list":
                items = ticket_service.list_tickets(
                    db, status=status, priority=priority, search=search, limit=20
                )
                return json.dumps(
                    {
                        "action": "list",
                        "count": len(items),
                        "tickets": [
                            {
                                "id": t.id,
                                "title": t.title,
                                "status": t.status,
                                "priority": t.priority,
                                "category": t.category,
                                "assignee": t.assignee,
                                "description": t.description,
                                "reporter_email": t.reporter_email or "",
                                "created_at": t.created_at.isoformat() if t.created_at else "",
                            }
                            for t in items
                        ],
                    }
                )

            if action == "get":
                if ticket_id is None:
                    return json.dumps({"error": "ticket_id is required for action='get'."})
                ticket = ticket_service.get_ticket(db, ticket_id)
                if not ticket:
                    return json.dumps({"error": f"Ticket #{ticket_id} not found."})
                return json.dumps(
                    {
                        "action": "get",
                        "ticket": {
                            "id": ticket.id,
                            "title": ticket.title,
                            "description": ticket.description,
                            "status": ticket.status,
                            "priority": ticket.priority,
                            "category": ticket.category,
                            "assignee": ticket.assignee,
                        },
                    }
                )

            if action == "create":
                if not title or len(title.strip()) < 3:
                    return json.dumps({"error": "title (at least 3 chars) is required for action='create'."})
                created = ticket_service.create_ticket(
                    db,
                    TicketCreate(
                        title=title.strip()[:200],
                        description=(description or "Created via SmartSupport AI Copilot.").strip()[:4000],
                        status=status or "open",
                        priority=priority or "medium",
                        category=(category or "general").strip()[:60],
                        assignee=(assignee or "Unassigned").strip()[:100],
                    ),
                )
                return json.dumps(
                    {
                        "action": "create",
                        "ticket": {
                            "id": created.id,
                            "title": created.title,
                            "description": created.description,
                            "status": created.status,
                            "priority": created.priority,
                            "category": created.category,
                            "assignee": created.assignee,
                        },
                    }
                )

            if action == "update":
                if ticket_id is None:
                    return json.dumps({"error": "ticket_id is required for action='update'."})
                updated = ticket_service.update_ticket(
                    db,
                    ticket_id,
                    TicketUpdate(
                        title=title,
                        description=description,
                        status=status,
                        priority=priority,
                        category=category,
                        assignee=assignee,
                    ),
                )
                if not updated:
                    return json.dumps({"error": f"Ticket #{ticket_id} not found."})
                return json.dumps(
                    {
                        "action": "update",
                        "ticket": {
                            "id": updated.id,
                            "title": updated.title,
                            "status": updated.status,
                            "priority": updated.priority,
                            "category": updated.category,
                            "assignee": updated.assignee,
                        },
                    }
                )

            return json.dumps({"error": f"Unsupported action '{action}'."})

    return [search_knowledge_base, manage_tickets]
