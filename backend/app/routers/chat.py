import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ChatMessage, ChatThread
from app.schemas import ChatMessageOut, ChatRequest, ChatResponse, ChatThreadOut, ToolCallTrace

router = APIRouter(prefix="/api", tags=["chat"])


def _thread_title_from_message(message: str) -> str:
    clean = " ".join(message.strip().split())
    return clean[:60] + ("…" if len(clean) > 60 else "")


@router.get("/threads", response_model=list[ChatThreadOut])
def list_threads(db: Session = Depends(get_db)) -> list[ChatThreadOut]:
    return db.query(ChatThread).order_by(ChatThread.updated_at.desc()).all()


@router.post("/threads", response_model=ChatThreadOut, status_code=status.HTTP_201_CREATED)
def create_thread(db: Session = Depends(get_db)) -> ChatThreadOut:
    thread = ChatThread(id=uuid.uuid4().hex, title="New conversation")
    db.add(thread)
    db.commit()
    db.refresh(thread)
    return thread


@router.delete("/threads/{thread_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_thread(thread_id: str, db: Session = Depends(get_db)) -> Response:
    thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Thread not found")
    db.delete(thread)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/threads/{thread_id}/messages", response_model=list[ChatMessageOut])
def get_thread_messages(thread_id: str, db: Session = Depends(get_db)) -> list[ChatMessageOut]:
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
def chat(request: Request, payload: ChatRequest, db: Session = Depends(get_db)) -> ChatResponse:
    thread_id = payload.thread_id or uuid.uuid4().hex
    thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
    if not thread:
        thread = ChatThread(id=thread_id, title=_thread_title_from_message(payload.message))
        db.add(thread)
        db.commit()
        db.refresh(thread)
    elif thread.title == "New conversation":
        thread.title = _thread_title_from_message(payload.message)
        db.commit()

    # Persist user message
    db.add(
        ChatMessage(
            thread_id=thread.id,
            role="user",
            content=payload.message,
            tool_calls_json="[]",
        )
    )
    thread.updated_at = datetime.now(timezone.utc)
    db.commit()

    # Invoke LangGraph stateful agent with thread_id memory
    agent = request.app.state.agent
    reply, tool_traces = agent.invoke(thread.id, payload.message)

    # Persist assistant message and tool-call trace
    db.add(
        ChatMessage(
            thread_id=thread.id,
            role="assistant",
            content=reply,
            tool_calls_json=json.dumps(tool_traces),
        )
    )
    thread.updated_at = datetime.now(timezone.utc)
    db.commit()

    return ChatResponse(
        thread_id=thread.id,
        thread_title=thread.title,
        reply=reply,
        tool_calls=[ToolCallTrace(**t) for t in tool_traces],
        provider=agent.provider,
        memory_backend=agent.memory_backend,
    )
