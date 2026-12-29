import { useState } from "react";
import { ChevronDown, ChevronRight, Plus, Send, Trash2, Wrench } from "lucide-react";
import type { ChatMessage, ChatThread, ToolCallTrace } from "../types";
import { RichText } from "./RichText";

interface Props {
  threads: ChatThread[];
  activeThreadId: string | null;
  messages: ChatMessage[];
  sending: boolean;
  onSelectThread: (id: string) => void;
  onNewThread: () => void;
  onDeleteThread: (id: string) => void;
  onSendMessage: (text: string) => void;
}

const STARTER_PROMPTS = [
  "Hi, my name is Priya",
  "Search the runbook for Postgres pool timeout and create a critical ticket for that",
  "List all open tickets",
  "Mark it resolved please",
];

function formatOutput(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function ToolTraceCard({ trace }: { trace: ToolCallTrace }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="trace-card">
      <button type="button" className="trace-toggle" onClick={() => setOpen((v) => !v)}>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <Wrench size={13} />
        <span>Tool called: {trace.tool}</span>
      </button>
      {open && (
        <div className="trace-body">
          <div>
            <strong>Arguments</strong>
            <pre className="trace-pre">{JSON.stringify(trace.args, null, 2)}</pre>
          </div>
          <div>
            <strong>Output</strong>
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
  sending,
  onSelectThread,
  onNewThread,
  onDeleteThread,
  onSendMessage,
}: Props) {
  const [draft, setDraft] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setDraft("");
    onSendMessage(text);
  }

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">LangGraph AI Copilot</h2>
          <p className="panel-subtitle">
            Stateful agent with <code>search_knowledge_base</code>, <code>manage_tickets</code>, and thread memory
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onNewThread}>
          <Plus size={15} /> New Thread
        </button>
      </div>

      <div className="copilot-layout">
        <aside className="thread-pane">
          <div style={{ fontSize: "0.74rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
            Saved Threads ({threads.length})
          </div>
          {threads.length === 0 ? (
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>
              No conversations yet. Send a message to start a thread.
            </div>
          ) : (
            threads.map((t) => (
              <div
                key={t.id}
                className={`thread-item ${t.id === activeThreadId ? "active" : ""}`}
                onClick={() => onSelectThread(t.id)}
              >
                <span className="thread-title" title={t.title}>
                  {t.title}
                </span>
                <button
                  type="button"
                  className="btn-danger"
                  aria-label="Delete thread"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteThread(t.id);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </aside>

        <section className="chat-pane">
          <div className="messages-scroll">
            {messages.length === 0 ? (
              <div>
                <h3 style={{ margin: "0 0 6px" }}>Try a live LangGraph workflow</h3>
                <p style={{ margin: 0, fontSize: "0.86rem", color: "#475569" }}>
                  Run these prompts in order on the same thread to showcase tool calling and multi-turn memory:
                </p>
                <div className="starter-grid">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="starter-btn"
                      onClick={() => onSendMessage(prompt)}
                      disabled={sending}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className={`msg-row ${msg.role}`}>
                  <div className="msg-bubble">
                    <RichText text={msg.content} />
                  </div>
                  {msg.tool_calls.map((tc, idx) => (
                    <ToolTraceCard key={`${msg.id}-${idx}`} trace={tc} />
                  ))}
                </div>
              ))
            )}
            {sending && (
              <div className="msg-row assistant">
                <div className="msg-bubble">Running LangGraph agent &amp; tools...</div>
              </div>
            )}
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
