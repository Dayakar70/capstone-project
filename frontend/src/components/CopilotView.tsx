import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import type { ChatMessage, ChatThread, ToolCallTrace } from "../types";
import { RichText } from "./RichText";

interface Props {
  threads: ChatThread[];
  activeThreadId: string | null;
  messages: ChatMessage[];
  pendingMessage: string | null;
  sending: boolean;
  userName?: string;
  canClearAll?: boolean;
  onSelectThread: (id: string) => void;
  onNewThread: () => void;
  onRenameThread: (id: string, title: string) => Promise<boolean>;
  onDeleteThread: (id: string) => void;
  onClearAllThreads: () => void;
  onSendMessage: (text: string) => void;
  onCopyReply: (text: string) => void;
}

const STARTER_PROMPTS = [
  { title: "Queue & KPI summary", text: "Show queue summary" },
  { title: "Check SLA breaches", text: "Check SLA breaches" },
  { title: "Unassigned tickets", text: "Show unassigned tickets" },
  { title: "Search a runbook", text: "Search the runbook for Postgres pool timeout" },
];

const QUICK_CHIPS = [
  "Show queue summary",
  "List all open tickets",
  "Check SLA breaches",
  "Show unassigned tickets",
  "Team workload summary",
  "Customer portal tickets",
];

function formatOutput(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatRelative(iso: string): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "";
  const mins = Math.floor((Date.now() - time) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

function ToolTraceCard({ trace }: { trace: ToolCallTrace }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`trace-card ${expanded ? "expanded" : ""}`}>
      <button
        type="button"
        className="trace-toggle trace-toggle-btn"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        <Wrench size={13} />
        <span>Tool called: {trace.tool}</span>
        <span className="trace-chevron">
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </span>
      </button>
      {expanded && (
        <div className="trace-body">
          <div>
            <div className="trace-label">Arguments</div>
            <pre className="trace-pre">{JSON.stringify(trace.args, null, 2)}</pre>
          </div>
          <div>
            <div className="trace-label">Output</div>
            <pre className="trace-pre">{formatOutput(trace.output)}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

export function CopilotView({
  threads,
  activeThreadId,
  messages,
  pendingMessage,
  sending,
  userName = "Support Lead",
  canClearAll = true,
  onSelectThread,
  onNewThread,
  onRenameThread,
  onDeleteThread,
  onClearAllThreads,
  onSendMessage,
  onCopyReply,
}: Props) {
  const [draft, setDraft] = useState("");
  const [threadQuery, setThreadQuery] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const endRef = useRef<HTMLDivElement | null>(null);

  function handleExportChat() {
    if (messages.length === 0) return;
    const active = threads.find((t) => t.id === activeThreadId);
    const lines = [
      `# ${active?.title ?? "SmartSupport AI Chat"}`,
      "",
      ...messages.map((m) => `**${m.role === "assistant" ? "SmartSupport AI" : userName}** (${formatTime(m.created_at)})\n${m.content}\n`),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `smartsupport-chat-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    if (typeof endRef.current?.scrollIntoView === "function") {
      endRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages.length, pendingMessage, sending]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setDraft("");
    onSendMessage(text);
  }

  function handleCopy(msg: ChatMessage) {
    onCopyReply(msg.content);
    setCopiedId(msg.id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === msg.id ? null : cur));
    }, 1500);
  }

  function startRename(t: ChatThread) {
    setEditingThreadId(t.id);
    setEditingTitle(t.title);
  }

  async function submitRename(e: React.FormEvent) {
    e.preventDefault();
    if (!editingThreadId) return;
    const clean = editingTitle.trim();
    if (!clean) return;
    const ok = await onRenameThread(editingThreadId, clean);
    if (ok) {
      setEditingThreadId(null);
      setEditingTitle("");
    }
  }

  const filteredThreads = threadQuery.trim()
    ? threads.filter((t) => t.title.toLowerCase().includes(threadQuery.trim().toLowerCase()))
    : threads;

  const showEmpty = messages.length === 0 && !pendingMessage;

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <div className="assistant-heading">
            <span className="assistant-mark"><Bot size={18} /></span>
            <div>
              <h2 className="panel-title">SmartSupport Assistant</h2>
              <p className="panel-subtitle">
                Instant answers, live ticket actions, and SLA insights
              </p>
            </div>
          </div>
        </div>
        <div className="copilot-top-btns">
          <button
            type="button"
            className="btn"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? "Hide chat history" : "Show chat history"}
            aria-label={sidebarOpen ? "Hide chat history" : "Show chat history"}
          >
            {sidebarOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              className="btn"
              onClick={handleExportChat}
              title="Export chat transcript"
              aria-label="Export chat transcript"
            >
              <Download size={14} /> Export
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={onNewThread}>
            <Plus size={15} /> New Chat
          </button>
        </div>
      </div>

      <div className={`copilot-layout ${sidebarOpen ? "" : "sidebar-hidden"}`}>
        {sidebarOpen && <aside className="thread-pane">
          <div className="thread-pane-head">
            <span>Chat History ({threads.length})</span>
            {canClearAll && threads.length > 0 && (
              <button
                type="button"
                className="thread-clear-btn"
                onClick={onClearAllThreads}
                title="Clear all threads"
              >
                Clear all
              </button>
            )}
          </div>

          {threads.length > 0 && (
            <div className="thread-search-wrap">
              <Search size={13} className="thread-search-icon" />
              <input
                className="input thread-search-input"
                placeholder="Search threads..."
                value={threadQuery}
                onChange={(e) => setThreadQuery(e.target.value)}
                aria-label="Search saved threads"
              />
            </div>
          )}

          {threads.length === 0 ? (
            <div className="thread-empty">
              <MessageSquare size={18} />
              <span>No saved conversations yet. Send a message to start a thread.</span>
            </div>
          ) : filteredThreads.length === 0 ? (
            <div className="thread-empty">
              <span>No threads match &ldquo;{threadQuery}&rdquo;.</span>
            </div>
          ) : (
            <div className="thread-list-scroll">
              {filteredThreads.map((t) => {
                const isEditing = editingThreadId === t.id;
                return (
                  <div
                    key={t.id}
                    className={`thread-item-pro ${t.id === activeThreadId ? "active" : ""}`}
                    onClick={() => {
                      if (!isEditing) onSelectThread(t.id);
                    }}
                  >
                    {isEditing ? (
                      <form className="thread-rename-form" onSubmit={submitRename} onClick={(e) => e.stopPropagation()}>
                        <input
                          className="input thread-rename-input"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          autoFocus
                          maxLength={200}
                        />
                        <button type="submit" className="icon-btn" aria-label="Save thread title">
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="Cancel rename"
                          onClick={() => setEditingThreadId(null)}
                        >
                          <X size={13} />
                        </button>
                      </form>
                    ) : (
                      <>
                        <div className="thread-item-main">
                          <span className="thread-title" title={t.title}>
                            {t.title}
                          </span>
                          <span className="thread-time">{formatRelative(t.updated_at)}</span>
                        </div>
                        <div className="thread-item-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="icon-btn thread-action-btn"
                            aria-label="Rename thread"
                            title="Rename"
                            onClick={() => startRename(t)}
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            type="button"
                            className="btn-danger thread-action-btn"
                            aria-label="Delete thread"
                            title="Delete"
                            onClick={() => onDeleteThread(t.id)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </aside>}

        <section className="chat-pane">
          <div className="messages-scroll">
            {showEmpty ? (
              <div className="assistant-empty">
                <span className="empty-orb"><Sparkles size={22} /></span>
                <h3>How can I help your support team?</h3>
                <p>
                  Ask a question, investigate an incident, or manage the support queue with natural language.
                </p>
                <div className="starter-grid">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt.title}
                      type="button"
                      className="starter-btn"
                      onClick={() => onSendMessage(prompt.text)}
                      disabled={sending}
                    >
                      <span className="starter-title">{prompt.title}</span>
                      <span>{prompt.text}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div key={msg.id} className={`msg-row-pro ${msg.role}`}>
                    <div className={`msg-avatar ${msg.role}`} aria-hidden="true">
                      {msg.role === "assistant" ? <Bot size={14} /> : userName.trim().charAt(0).toUpperCase() || "U"}
                    </div>
                    <div className="msg-col">
                      <div className="msg-bubble">
                        <RichText text={msg.content} />
                      </div>
                      <div className="msg-meta-bar">
                        {msg.created_at && <span className="msg-time">{formatTime(msg.created_at)}</span>}
                        {msg.role === "assistant" && (
                          <button
                            type="button"
                            className="msg-copy-btn"
                            onClick={() => handleCopy(msg)}
                            title="Copy reply"
                            aria-label="Copy reply"
                          >
                            {copiedId === msg.id ? <Check size={12} /> : <Copy size={12} />}
                            <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                          </button>
                        )}
                      </div>
                      {msg.tool_calls.map((tc, idx) => (
                        <ToolTraceCard key={`${msg.id}-${idx}`} trace={tc} />
                      ))}
                    </div>
                  </div>
                ))}
                {pendingMessage && (
                  <div className="msg-row-pro user pending">
                    <div className="msg-avatar user" aria-hidden="true">
                      {userName.trim().charAt(0).toUpperCase() || "U"}
                    </div>
                    <div className="msg-col">
                      <div className="msg-bubble">
                        <RichText text={pendingMessage} />
                      </div>
                      <span className="msg-time">Sending...</span>
                    </div>
                  </div>
                )}
              </>
            )}
            {sending && (
              <div className="msg-row-pro assistant">
                <div className="msg-avatar assistant" aria-hidden="true">
                  <Bot size={14} />
                </div>
                <div className="msg-col">
                  <div className="msg-bubble typing-bubble" role="status" aria-live="polite">
                    <span className="typing-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                    <span>Assistant is working...</span>
                  </div>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="quick-chips-bar" aria-label="Quick assistant prompts">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                className="quick-chip"
                disabled={sending}
                onClick={() => onSendMessage(chip)}
              >
                {chip}
              </button>
            ))}
          </div>

          <form className="composer" onSubmit={submit}>
            <input
              className="input"
              placeholder="Ask about a runbook, list/create/update tickets, or test thread memory..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={sending}
            />
            <button type="submit" className="btn btn-primary" disabled={sending || !draft.trim()}>
              <Send size={15} /> Send
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
