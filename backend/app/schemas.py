from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

TicketStatus = Literal["open", "in_progress", "resolved", "closed"]
TicketPriority = Literal["low", "medium", "high", "critical"]


class TicketBase(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(default="", max_length=4000)
    status: TicketStatus = "open"
    priority: TicketPriority = "medium"
    category: str = Field(default="general", min_length=2, max_length=60)
    assignee: str = Field(default="Unassigned", min_length=1, max_length=100)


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
