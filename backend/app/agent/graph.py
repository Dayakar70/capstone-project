import json
import logging
import re
import uuid
from collections.abc import Callable
from typing import Any

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from sqlalchemy.orm import Session

from app.agent.tools import build_tools
from app.config import Settings

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "You are OpsDesk AI, an intelligent IT support and ticket triage copilot. "
    "You have exactly two tools:\n"
    "1. search_knowledge_base — search internal runbooks and troubleshooting guides.\n"
    "2. manage_tickets — list, inspect, create, or update support tickets in PostgreSQL.\n"
    "Always use tools when looking up troubleshooting steps or reading/modifying tickets. "
    "Keep responses concise, structured, and actionable. Remember prior turns in this thread."
)


def _extract_memory_context(messages: list[BaseMessage]) -> dict[str, Any]:
    """Read prior thread messages (hydrated from LangGraph checkpoint) to derive conversational context."""
    user_name: str | None = None
    last_ticket_id: int | None = None
    last_ticket_title: str | None = None
    last_kb_title: str | None = None
    last_kb_category: str | None = None
    last_kb_summary: str | None = None

    for msg in messages:
        if isinstance(msg, HumanMessage) and isinstance(msg.content, str):
            name_match = re.search(
                r"\b(?:my name is|i am|i'm|call me)\s+([A-Z][a-zA-Z]{1,24})\b",
                msg.content,
            )
            if name_match and name_match.group(1).lower() not in {
                "having", "seeing", "getting", "trying", "facing", "looking", "asking", "checking"
            }:
                user_name = name_match.group(1)
        elif isinstance(msg, ToolMessage):
            try:
                data = json.loads(str(msg.content))
            except json.JSONDecodeError:
                continue
            if msg.name == "search_knowledge_base" and data.get("results"):
                first = data["results"][0]
                last_kb_title = first.get("title")
                last_kb_category = first.get("category")
                last_kb_summary = first.get("summary")
            elif msg.name == "manage_tickets":
                ticket = data.get("ticket")
                if isinstance(ticket, dict) and ticket.get("id"):
                    last_ticket_id = int(ticket["id"])
                    last_ticket_title = ticket.get("title")

    return {
        "user_name": user_name,
        "last_ticket_id": last_ticket_id,
        "last_ticket_title": last_ticket_title,
        "last_kb_title": last_kb_title,
        "last_kb_category": last_kb_category,
        "last_kb_summary": last_kb_summary,
    }


def _detect_priority(text: str) -> str | None:
    low = text.lower()
    if any(w in low for w in ("critical", "p0", "p1", "sev0", "sev1", "urgent", "outage")):
        return "critical"
    if any(w in low for w in ("high priority", "high", "p2", "sev2")):
        return "high"
    if any(w in low for w in ("low priority", "low", "p4", "minor")):
        return "low"
    if any(w in low for w in ("medium", "normal", "p3")):
        return "medium"
    return None


def _detect_status(text: str) -> str | None:
    low = text.lower()
    if any(w in low for w in ("resolved", "resolve", "fixed", "done")):
        return "resolved"
    if any(w in low for w in ("closed", "close")):
        return "closed"
    if any(w in low for w in ("in progress", "in_progress", "working on", "start")):
        return "in_progress"
    if any(w in low for w in ("reopen", "open")):
        return "open"
    return None


def _detect_category(text: str) -> str | None:
    low = text.lower()
    mapping = {
        "database": ("postgres", "postgresql", "database", "db", "pool", "sql", "timeout"),
        "network": ("vpn", "network", "dns", "handshake", "ike", "connectivity"),
        "infrastructure": ("kubernetes", "k8s", "pod", "crashloop", "oom", "docker", "container"),
        "security": ("ssl", "tls", "https", "certificate", "cert", "security"),
        "cloud": ("aws", "alb", "502", "gateway", "ec2", "ecs", "deploy"),
        "access": ("mfa", "password", "lockout", "login", "auth", "sso", "account"),
    }
    for cat, keywords in mapping.items():
        if any(k in low for k in keywords):
            return cat
    return None


def _extract_ticket_title(text: str, fallback_kb_title: str | None = None) -> str:
    quoted = re.search(r"[\"']([^\"']{3,160})[\"']", text)
    if quoted:
        return quoted.group(1).strip()

    for pattern in (
        r"(?:create|open|log|file|raise)\s+(?:a\s+)?(?:(?:critical|high|medium|low)\s+(?:priority\s+)?)?ticket\s+(?:for|about|titled|regarding)\s+(.+)",
        r"(?:ticket)\s*:\s*(.+)",
    ):
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            candidate = match.group(1).strip(" .!?")
            if candidate.lower() in {"that", "this", "it", "the issue", "above"} and fallback_kb_title:
                return f"Investigate: {fallback_kb_title}"
            if len(candidate) >= 3:
                return candidate[0].upper() + candidate[1:200]

    if fallback_kb_title:
        return f"Investigate: {fallback_kb_title}"
    return "Support incident reported via OpsDesk Copilot"


def _demo_planner_node(state: MessagesState) -> dict[str, list[BaseMessage]]:
    """Deterministic LangGraph planner that drives both real tools and thread memory with zero API keys."""
    messages = state["messages"]

    # Locate the current turn slice (everything after the most recent HumanMessage)
    last_human_idx = -1
    for i in range(len(messages) - 1, -1, -1):
        if isinstance(messages[i], HumanMessage):
            last_human_idx = i
            break

    human_text = str(messages[last_human_idx].content).strip() if last_human_idx >= 0 else ""
    low = human_text.lower()
    turn_tool_msgs = [m for m in messages[last_human_idx + 1 :] if isinstance(m, ToolMessage)]
    called_tools = {m.name for m in turn_tool_msgs}
    ctx = _extract_memory_context(messages)

    wants_kb = any(
        w in low
        for w in (
            "runbook", "kb", "knowledge", "how do i", "how to", "troubleshoot",
            "fix", "postgres", "pool", "vpn", "handshake", "kubernetes", "k8s",
            "crashloop", "oom", "ssl", "tls", "certificate", "502", "alb", "mfa",
            "lockout", "password", "guide", "search",
        )
    )
    wants_create = bool(
        re.search(r"\b(create|open|log|file|raise)\b.*\bticket\b", low)
        or "new ticket" in low
    )
    wants_update = bool(
        re.search(r"\b(update|mark|set|close|resolve|assign|reopen|escalate)\b", low)
        and (
            "ticket" in low
            or "#" in low
            or "it " in f"{low} "
            or ctx["last_ticket_id"] is not None
        )
    )
    wants_list = bool(
        re.search(r"\b(list|show|view|all|open|critical|active|current)\b.*\btickets?\b", low)
    ) and not wants_create and not wants_update
    wants_get = bool(re.search(r"\b(?:ticket|id)\s*#?\s*(\d+)\b", low)) and not wants_update

    # If the user is asking purely about their remembered name or earlier conversation
    asks_memory = any(
        phrase in low
        for phrase in ("my name", "who am i", "remember", "earlier", "previous", "what did we")
    )

    # First-pass tool selection
    if wants_kb and "search_knowledge_base" not in called_tools and not asks_memory:
        category = _detect_category(human_text)
        return {
            "messages": [
                AIMessage(
                    content="",
                    tool_calls=[
                        {
                            "name": "search_knowledge_base",
                            "args": {"query": human_text, "category": category},
                            "id": f"call_{uuid.uuid4().hex[:12]}",
                        }
                    ],
                )
            ]
        }

    if wants_create and "manage_tickets" not in called_tools:
        title = _extract_ticket_title(human_text, ctx["last_kb_title"])
        priority = _detect_priority(human_text) or "medium"
        category = _detect_category(human_text) or ctx["last_kb_category"] or "general"
        desc_parts = [f"Reported via OpsDesk AI: {human_text}"]
        if ctx["last_kb_title"]:
            desc_parts.append(f"Related runbook: {ctx['last_kb_title']}")
        if ctx["user_name"]:
            desc_parts.append(f"Requested by: {ctx['user_name']}")
        return {
            "messages": [
                AIMessage(
                    content="",
                    tool_calls=[
                        {
                            "name": "manage_tickets",
                            "args": {
                                "action": "create",
                                "title": title,
                                "description": "\n".join(desc_parts),
                                "priority": priority,
                                "category": category,
                                "assignee": ctx["user_name"] or "Unassigned",
                            },
                            "id": f"call_{uuid.uuid4().hex[:12]}",
                        }
                    ],
                )
            ]
        }

    if wants_update and "manage_tickets" not in called_tools:
        id_match = re.search(r"#?\b(\d+)\b", human_text)
        ticket_id = int(id_match.group(1)) if id_match else ctx["last_ticket_id"]
        status = _detect_status(human_text)
        priority = _detect_priority(human_text)
        assignee_match = re.search(r"assign(?:ed)?\s+(?:it\s+)?to\s+([A-Za-z][A-Za-z0-9 _-]{1,30})", human_text, re.I)
        assignee = assignee_match.group(1).strip(" .!?") if assignee_match else None
        if ticket_id and (status or priority or assignee):
            return {
                "messages": [
                    AIMessage(
                        content="",
                        tool_calls=[
                            {
                                "name": "manage_tickets",
                                "args": {
                                    "action": "update",
                                    "ticket_id": ticket_id,
                                    "status": status,
                                    "priority": priority,
                                    "assignee": assignee,
                                },
                                "id": f"call_{uuid.uuid4().hex[:12]}",
                            }
                        ],
                    )
                ]
            }

    if wants_get and "manage_tickets" not in called_tools:
        id_match = re.search(r"\b(?:ticket|id)\s*#?\s*(\d+)\b", low)
        if id_match:
            return {
                "messages": [
                    AIMessage(
                        content="",
                        tool_calls=[
                            {
                                "name": "manage_tickets",
                                "args": {"action": "get", "ticket_id": int(id_match.group(1))},
                                "id": f"call_{uuid.uuid4().hex[:12]}",
                            }
                        ],
                    )
                ]
            }

    if wants_list and "manage_tickets" not in called_tools:
        status_filter = None
        for st in ("open", "in_progress", "resolved", "closed"):
            if st.replace("_", " ") in low or st in low:
                status_filter = st
                break
        priority_filter = _detect_priority(human_text) if any(
            p in low for p in ("critical", "high", "medium", "low")
        ) else None
        return {
            "messages": [
                AIMessage(
                    content="",
                    tool_calls=[
                        {
                            "name": "manage_tickets",
                            "args": {
                                "action": "list",
                                "status": status_filter,
                                "priority": priority_filter,
                            },
                            "id": f"call_{uuid.uuid4().hex[:12]}",
                        }
                    ],
                )
            ]
        }

    # Compose final response using tool outputs + thread memory
    greeting = f"{ctx['user_name']}, " if ctx["user_name"] else ""
    parts: list[str] = []

    for tm in turn_tool_msgs:
        try:
            payload = json.loads(str(tm.content))
        except json.JSONDecodeError:
            parts.append(str(tm.content))
            continue

        if tm.name == "search_knowledge_base":
            results = payload.get("results", [])
            if not results:
                parts.append(f"I searched the knowledge base for **{payload.get('query')}** and found no matching runbooks.")
            else:
                lines = [f"Found **{len(results)}** matching runbook(s):"]
                for r in results:
                    lines.append(f"- **{r['title']}** (`{r['category']}`): {r['summary']}\n  Steps:\n  {r['content'].replace(chr(10), chr(10) + '  ')}")
                parts.append("\n".join(lines))

        elif tm.name == "manage_tickets":
            if payload.get("error"):
                parts.append(f"Ticket tool error: {payload['error']}")
            elif payload.get("action") == "list":
                tickets = payload.get("tickets", [])
                if not tickets:
                    parts.append("No tickets matched your filter.")
                else:
                    lines = [f"Found **{len(tickets)}** ticket(s):"]
                    for t in tickets:
                        lines.append(
                            f"- **#{t['id']}** {t['title']} — status: `{t['status']}`, priority: `{t['priority']}`, assignee: {t['assignee']}"
                        )
                    parts.append("\n".join(lines))
            elif payload.get("action") == "create":
                t = payload["ticket"]
                parts.append(
                    f"Created ticket **#{t['id']}**: **{t['title']}**\n"
                    f"- Status: `{t['status']}` | Priority: `{t['priority']}` | Category: `{t['category']}` | Assignee: {t['assignee']}"
                )
            elif payload.get("action") == "update":
                t = payload["ticket"]
                parts.append(
                    f"Updated ticket **#{t['id']}**: **{t['title']}**\n"
                    f"- Status: `{t['status']}` | Priority: `{t['priority']}` | Assignee: {t['assignee']}"
                )
            elif payload.get("action") == "get":
                t = payload["ticket"]
                parts.append(
                    f"**Ticket #{t['id']} — {t['title']}**\n"
                    f"- Status: `{t['status']}` | Priority: `{t['priority']}` | Category: `{t['category']}` | Assignee: {t['assignee']}\n"
                    f"- Description: {t['description']}"
                )

    if parts:
        reply = (f"Here's what I found, {greeting[:-2]}:\n\n" if greeting else "") + "\n\n".join(parts)
        return {"messages": [AIMessage(content=reply)]}

    if asks_memory:
        mem_lines = []
        if ctx["user_name"]:
            mem_lines.append(f"- Your name: **{ctx['user_name']}**")
        if ctx["last_kb_title"]:
            mem_lines.append(f"- Last runbook consulted: **{ctx['last_kb_title']}**")
        if ctx["last_ticket_id"]:
            mem_lines.append(f"- Last ticket referenced: **#{ctx['last_ticket_id']}** ({ctx['last_ticket_title']})")
        if mem_lines:
            return {
                "messages": [
                    AIMessage(
                        content="From this thread's LangGraph memory, I remember:\n" + "\n".join(mem_lines)
                    )
                ]
            }
        return {
            "messages": [
                AIMessage(content="This thread doesn't have any saved context yet. Try introducing yourself or asking about a runbook or ticket!")
            ]
        }

    if re.search(r"\b(?:my name is|i am|i'm|call me)\s+[A-Z][a-zA-Z]{1,24}\b", human_text) and ctx["user_name"]:
        return {
            "messages": [
                AIMessage(
                    content=(
                        f"Nice to meet you, **{ctx['user_name']}**! I've stored your name in this thread's "
                        "LangGraph memory. I can search the PostgreSQL knowledge base (`search_knowledge_base`) "
                        "or list, create, and update tickets (`manage_tickets`). How can I help?"
                    )
                )
            ]
        }

    return {
        "messages": [
            AIMessage(
                content=(
                    f"{'Hi ' + ctx['user_name'] + '! ' if ctx['user_name'] else ''}"
                    "I'm **OpsDesk AI**, powered by LangGraph with two PostgreSQL-backed tools and thread memory. Try asking:\n"
                    "- *\"Search the runbook for Postgres pool timeout\"*\n"
                    "- *\"List all open tickets\"*\n"
                    "- *\"Create a critical ticket for API 502 errors\"*\n"
                    "- *\"Mark it resolved\"* (uses memory from the previous turn!)"
                )
            )
        ]
    }


def _create_checkpointer(settings: Settings):
    """Initialize PostgresSaver when PostgreSQL is configured, else fall back to MemorySaver."""
    use_postgres = settings.database_url.startswith("postgresql") and settings.checkpointer_backend in {
        "auto",
        "postgres",
    }
    if use_postgres:
        try:
            from langgraph.checkpoint.postgres import PostgresSaver
            from psycopg_pool import ConnectionPool

            pool = ConnectionPool(
                conninfo=settings.psycopg_dsn,
                max_size=5,
                kwargs={"autocommit": True, "prepare_threshold": 0},
            )
            saver = PostgresSaver(pool)
            saver.setup()
            logger.info("LangGraph checkpointer initialized with PostgresSaver.")
            return saver, "postgres", pool
        except Exception as exc:  # pragma: no cover - exercised only when PG unavailable
            if settings.checkpointer_backend == "postgres":
                raise
            logger.warning("Falling back to MemorySaver (PostgresSaver unavailable: %s)", exc)

    return MemorySaver(), "memory", None


def _build_llm(settings: Settings, tools: list[Any]):
    provider = settings.effective_provider
    if provider == "gemini":
        from langchain_google_genai import ChatGoogleGenerativeAI

        llm = ChatGoogleGenerativeAI(
            model=settings.gemini_model,
            google_api_key=settings.gemini_api_key,
            temperature=0.2,
        )
        return llm.bind_tools(tools), "gemini"
    if provider == "openai":
        from langchain_openai import ChatOpenAI

        llm = ChatOpenAI(
            model=settings.openai_model,
            api_key=settings.openai_api_key,
            temperature=0.2,
        )
        return llm.bind_tools(tools), "openai"
    return None, "demo"


class OpsDeskAgent:
    def __init__(self, settings: Settings, session_factory: Callable[[], Session]):
        self.settings = settings
        self.tools = build_tools(session_factory)
        self.llm, self.provider = _build_llm(settings, self.tools)
        self.checkpointer, self.memory_backend, self._pool = _create_checkpointer(settings)

        def agent_node(state: MessagesState) -> dict[str, list[BaseMessage]]:
            if self.llm is None:
                return _demo_planner_node(state)
            messages = [SystemMessage(content=SYSTEM_PROMPT), *state["messages"]]
            response = self.llm.invoke(messages)
            return {"messages": [response]}

        builder = StateGraph(MessagesState)
        builder.add_node("agent", agent_node)
        builder.add_node("tools", ToolNode(self.tools))
        builder.add_edge(START, "agent")
        builder.add_conditional_edges("agent", tools_condition, {"tools": "tools", END: END})
        builder.add_edge("tools", "agent")

        self.graph = builder.compile(checkpointer=self.checkpointer)

    def invoke(self, thread_id: str, user_message: str) -> tuple[str, list[dict[str, Any]]]:
        config = {"configurable": {"thread_id": thread_id}, "recursion_limit": 10}
        result = self.graph.invoke({"messages": [HumanMessage(content=user_message)]}, config=config)
        messages: list[BaseMessage] = result["messages"]

        # Only inspect messages produced during the current turn
        last_human_idx = -1
        for i in range(len(messages) - 1, -1, -1):
            if isinstance(messages[i], HumanMessage):
                last_human_idx = i
                break

        turn_messages = messages[last_human_idx + 1 :] if last_human_idx >= 0 else messages
        tool_call_args: dict[str, tuple[str, dict[str, Any]]] = {}
        traces: list[dict[str, Any]] = []
        final_reply = ""

        for msg in turn_messages:
            if isinstance(msg, AIMessage):
                if msg.tool_calls:
                    for tc in msg.tool_calls:
                        tc_id = tc.get("id", "")
                        tool_call_args[tc_id] = (tc.get("name", "unknown"), tc.get("args", {}))
                if msg.content:
                    final_reply = str(msg.content)
            elif isinstance(msg, ToolMessage):
                tc_id = getattr(msg, "tool_call_id", "")
                name, args = tool_call_args.get(tc_id, (msg.name or "unknown", {}))
                traces.append(
                    {
                        "tool": name,
                        "args": args,
                        "output": str(msg.content),
                    }
                )

        if not final_reply:
            final_reply = "Completed the request."

        return final_reply, traces

    def close(self) -> None:
        if self._pool is not None:
            self._pool.close()
