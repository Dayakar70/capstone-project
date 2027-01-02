import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ChatMessage, ChatThread, User
from app.schemas import (
    ChatMessageOut,
    ChatRequest,
    ChatResponse,
    ChatThreadOut,
    ChatThreadUpdate,
    ToolCallTrace,
)
from app.security import get_optional_user, require_roles

router = APIRouter(prefix="/api", tags=["chat"])


def _thread_title_from_message(message: str) -> str:
    clean = " ".join(message.strip().split())
    return clean[:60] + ("…" if len(clean) > 60 else "")


@router.get("/threads", response_model=list[ChatThreadOut])
def list_threads(
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> list[ChatThreadOut]:
    require_roles(current_user, {"admin", "lead", "agent"}, "access AI Copilot threads")
    return db.query(ChatThread).order_by(ChatThread.updated_at.desc()).all()


@router.post("/threads", response_model=ChatThreadOut, status_code=status.HTTP_201_CREATED)
def create_thread(
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> ChatThreadOut:
    require_roles(current_user, {"admin", "lead", "agent"}, "create AI Copilot threads")
    thread = ChatThread(id=uuid.uuid4().hex, title="New conversation")
    db.add(thread)
    db.commit()
    db.refresh(thread)
    return thread


@router.patch("/threads/{thread_id}", response_model=ChatThreadOut)
def rename_thread(
    thread_id: str,
    payload: ChatThreadUpdate,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> ChatThreadOut:
    require_roles(current_user, {"admin", "lead", "agent"}, "rename AI Copilot threads")
    thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Thread not found")
    clean = " ".join(payload.title.strip().split())
    if not clean:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Thread title cannot be empty",
        )
    thread.title = clean[:200]
    db.commit()
    db.refresh(thread)
    return thread


@router.delete("/threads", status_code=status.HTTP_204_NO_CONTENT)
def clear_all_threads(
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> Response:
    require_roles(current_user, {"admin", "lead"}, "clear all AI Copilot threads")
    db.query(ChatMessage).delete()
    db.query(ChatThread).delete()
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/threads/{thread_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_thread(
    thread_id: str,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> Response:
    require_roles(current_user, {"admin", "lead", "agent"}, "delete AI Copilot threads")
    thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Thread not found")
    db.delete(thread)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/threads/{thread_id}/messages", response_model=list[ChatMessageOut])
def get_thread_messages(
    thread_id: str,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> list[ChatMessageOut]:
    require_roles(current_user, {"admin", "lead", "agent"}, "read AI Copilot messages")
    thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Thread not found")
    messages = (
        db.query(ChatMessage)
        .filter(ChatMessage.thread_id == thread_id)
        .order_by(ChatMessage.id.asc())
        .all()
    )
    out: list[ChatMessageOut] = []
    for msg in messages:
        try:
            raw_traces = json.loads(msg.tool_calls_json or "[]")
        except json.JSONDecodeError:
            raw_traces = []
        out.append(
            ChatMessageOut(
                id=msg.id,
                thread_id=msg.thread_id,
                role=msg.role,
                content=msg.content,
                tool_calls=[ToolCallTrace(**item) for item in raw_traces],
                created_at=msg.created_at,
            )
        )
    return out


@router.post("/chat", response_model=ChatResponse)
def chat(
    request: Request,
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> ChatResponse:
    require_roles(current_user, {"admin", "lead", "agent"}, "use the internal AI Copilot")
    existing_thread = None
    if payload.thread_id:
        existing_thread = db.query(ChatThread).filter(ChatThread.id == payload.thread_id).first()

    thread_id = existing_thread.id if existing_thread else (payload.thread_id or uuid.uuid4().hex)
    thread_title = (
        _thread_title_from_message(payload.message)
        if not existing_thread or existing_thread.title == "New conversation"
        else existing_thread.title
    )

    # Invoke LangGraph stateful agent BEFORE creating/committing DB rows so failures never leave orphan threads
    agent = request.app.state.agent
    try:
        reply, tool_traces = agent.invoke(thread_id, payload.message)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Assistant failed to respond: {type(exc).__name__}",
        ) from exc

    now = datetime.now(timezone.utc)
    thread = existing_thread
    if not thread:
        thread = ChatThread(id=thread_id, title=thread_title, updated_at=now)
        db.add(thread)
    else:
        thread.title = thread_title
        thread.updated_at = now

    db.add(
        ChatMessage(
            thread_id=thread.id,
            role="user",
            content=payload.message,
            tool_calls_json="[]",
        )
    )
    db.add(
        ChatMessage(
            thread_id=thread.id,
            role="assistant",
            content=reply,
            tool_calls_json=json.dumps(tool_traces),
        )
    )
    db.commit()

    return ChatResponse(
        thread_id=thread.id,
        thread_title=thread.title,
        reply=reply,
        tool_calls=[ToolCallTrace(**t) for t in tool_traces],
        provider=agent.provider,
        memory_backend=agent.memory_backend,
    )
