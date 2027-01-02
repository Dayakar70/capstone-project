from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

TicketStatus = Literal["open", "in_progress", "resolved", "closed"]
TicketPriority = Literal["low", "medium", "high", "critical"]
UserRole = Literal["admin", "lead", "agent", "customer"]


class TicketBase(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(default="", max_length=4000)
    status: TicketStatus = "open"
    priority: TicketPriority = "medium"
    category: str = Field(default="general", min_length=2, max_length=60)
    assignee: str = Field(default="Unassigned", min_length=1, max_length=100)
    reporter_email: str = Field(default="", max_length=150)


class TicketCreate(TicketBase):
    pass


class TicketUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    status: TicketStatus | None = None
    priority: TicketPriority | None = None
    category: str | None = Field(default=None, min_length=2, max_length=60)
    assignee: str | None = Field(default=None, min_length=1, max_length=100)


class TicketOut(TicketBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


class KBArticleCreate(BaseModel):
    slug: str = Field(..., min_length=3, max_length=120, pattern=r"^[a-z0-9-]+$")
    title: str = Field(..., min_length=3, max_length=200)
    category: str = Field(..., min_length=2, max_length=60)
    summary: str = Field(..., min_length=5, max_length=1000)
    content: str = Field(..., min_length=10, max_length=10000)
    tags: str = Field(default="", max_length=300)


class KBArticleUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    category: str | None = Field(default=None, min_length=2, max_length=60)
    summary: str | None = Field(default=None, min_length=5, max_length=1000)
    content: str | None = Field(default=None, min_length=10, max_length=10000)
    tags: str | None = Field(default=None, max_length=300)


class KBArticleOut(KBArticleCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class ToolCallTrace(BaseModel):
    tool: str
    args: dict[str, Any] = Field(default_factory=dict)
    output: str = ""


class ChatRequest(BaseModel):
    thread_id: str | None = Field(default=None, max_length=64)
    message: str = Field(..., min_length=1, max_length=4000)


class ChatResponse(BaseModel):
    thread_id: str
    thread_title: str
    reply: str
    tool_calls: list[ToolCallTrace] = Field(default_factory=list)
    provider: str
    memory_backend: str


class ChatMessageOut(BaseModel):
    id: int
    thread_id: str
    role: str
    content: str
    tool_calls: list[ToolCallTrace] = Field(default_factory=list)
    created_at: datetime


class ChatThreadUpdate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)


class ChatThreadOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    created_at: datetime
    updated_at: datetime


class MetricsOut(BaseModel):
    total_tickets: int
    open_tickets: int
    in_progress_tickets: int
    resolved_tickets: int
    critical_tickets: int
    kb_articles: int
    chat_threads: int
    llm_provider: str
    memory_backend: str


class HealthOut(BaseModel):
    status: str
    database: str
    llm_provider: str
    memory_backend: str
    version: str


class TeamMemberCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    role: str = Field(default="Support Engineer", min_length=2, max_length=80)
    email: str = Field(default="", max_length=150)


class TeamMemberOut(TeamMemberCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: UserRole
    created_at: datetime


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=150)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=150)
    password: str = Field(..., min_length=1, max_length=128)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class TicketCommentCreate(BaseModel):
    body: str = Field(..., min_length=1, max_length=3000)
    is_internal: bool = False
    author_name: str = Field(default="Support Team", max_length=100)


class TicketCommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ticket_id: int
    author_name: str
    author_role: str
    body: str
    is_internal: bool
    created_at: datetime
