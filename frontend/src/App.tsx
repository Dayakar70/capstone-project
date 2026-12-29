import { useCallback, useEffect, useState } from "react";
import { BookOpen, Bot, ClipboardCheck, Ticket as TicketIcon } from "lucide-react";
import { api } from "./api";
import { BlueprintView } from "./components/BlueprintView";
import { CopilotView } from "./components/CopilotView";
import { KnowledgeBaseView } from "./components/KnowledgeBaseView";
import { TicketsView } from "./components/TicketsView";
import type { ChatMessage, ChatThread, KBArticle, Metrics, Ticket, TicketPriority, TicketStatus } from "./types";

type Tab = "copilot" | "tickets" | "kb" | "blueprint";

export default function App() {
  const [tab, setTab] = useState<Tab>("copilot");
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [articles, setArticles] = useState<KBArticle[]>([]);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setMetrics(await api.getMetrics());
  }, []);

  const loadTickets = useCallback(async (filters?: { status?: string; priority?: string; search?: string }) => {
    setTickets(await api.listTickets(filters));
  }, []);

  const loadKB = useCallback(async (params?: { q?: string; category?: string }) => {
    setArticles(await api.listKB(params));
  }, []);

  const loadThreads = useCallback(async () => {
    const list = await api.listThreads();
    setThreads(list);
    return list;
  }, []);

  useEffect(() => {
    Promise.all([loadMetrics(), loadTickets(), loadKB(), loadThreads()])
      .then(([, , , threadList]) => {
        if (threadList.length > 0) {
          setActiveThreadId(threadList[0].id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to reach FastAPI backend"));
  }, [loadMetrics, loadTickets, loadKB, loadThreads]);

  useEffect(() => {
    if (!activeThreadId) {
      setMessages([]);
      return;
    }
    api
      .getThreadMessages(activeThreadId)
      .then(setMessages)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load thread history"));
  }, [activeThreadId]);

  async function handleNewThread() {
    setError(null);
    try {
      const created = await api.createThread();
      await loadThreads();
      await loadMetrics();
      setActiveThreadId(created.id);
      setMessages([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create thread");
    }
  }

  async function handleDeleteThread(id: string) {
    setError(null);
    try {
      await api.deleteThread(id);
      const updated = await loadThreads();
      await loadMetrics();
      if (activeThreadId === id) {
        setActiveThreadId(updated[0]?.id ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete thread");
    }
  }

  async function handleSendMessage(text: string) {
    setError(null);
    setSending(true);
    try {
      const resp = await api.sendChat({ thread_id: activeThreadId, message: text });
      setActiveThreadId(resp.thread_id);
      const [history] = await Promise.all([
        api.getThreadMessages(resp.thread_id),
        loadThreads(),
        loadTickets(),
        loadMetrics(),
      ]);
      setMessages(history);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chat request failed");
    } finally {
      setSending(false);
    }
  }

  async function handleCreateTicket(payload: {
    title: string;
    description: string;
    priority: TicketPriority;
    category: string;
    assignee: string;
  }): Promise<boolean> {
    setError(null);
    try {
      await api.createTicket(payload);
      await Promise.all([loadTickets(), loadMetrics()]);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create ticket");
      return false;
    }
  }

  async function handleUpdateTicketStatus(id: number, status: TicketStatus) {
    setError(null);
    try {
      await api.updateTicket(id, { status });
      await Promise.all([loadTickets(), loadMetrics()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update ticket status");
    }
  }

  async function handleDeleteTicket(id: number) {
    setError(null);
    try {
      await api.deleteTicket(id);
      await Promise.all([loadTickets(), loadMetrics()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete ticket");
    }
  }

  async function handleCreateKB(payload: {
    slug: string;
    title: string;
    category: string;
    summary: string;
    content: string;
    tags: string;
  }): Promise<boolean> {
    setError(null);
    try {
      await api.createKB(payload);
      await Promise.all([loadKB(), loadMetrics()]);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create KB article");
      return false;
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">AI</div>
          <div>
            <h1>OpsDesk AI</h1>
            <span>Week 12 Capstone Project</span>
          </div>
        </div>

        <nav className="nav-list" aria-label="Primary navigation">
          <button
            type="button"
            className={`nav-btn ${tab === "copilot" ? "active" : ""}`}
            onClick={() => setTab("copilot")}
          >
            <Bot size={17} /> AI Copilot
            <span className="nav-badge">{metrics?.chat_threads ?? 0}</span>
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === "tickets" ? "active" : ""}`}
            onClick={() => setTab("tickets")}
          >
            <TicketIcon size={17} /> Tickets
            <span className="nav-badge">{metrics?.open_tickets ?? 0}</span>
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === "kb" ? "active" : ""}`}
            onClick={() => setTab("kb")}
          >
            <BookOpen size={17} /> Knowledge Base
            <span className="nav-badge">{metrics?.kb_articles ?? 0}</span>
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === "blueprint" ? "active" : ""}`}
            onClick={() => setTab("blueprint")}
          >
            <ClipboardCheck size={17} /> Capstone Matrix
          </button>
        </nav>

        <div className="runtime-card">
          <div style={{ fontWeight: 600, color: "#f8fafc" }}>Runtime Status</div>
          <div className="runtime-row">
            <span>LLM Mode</span>
            <span className="runtime-pill">{metrics?.llm_provider ?? "loading"}</span>
          </div>
          <div className="runtime-row">
            <span>Memory</span>
            <span className="runtime-pill">{metrics?.memory_backend ?? "loading"}</span>
          </div>
          <div className="runtime-row">
            <span>API Docs</span>
            <a href="/docs" target="_blank" rel="noreferrer" style={{ color: "#93c5fd", textDecoration: "none" }}>
              /docs
            </a>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <section className="kpi-grid" aria-label="Dashboard metrics">
          <div className="kpi-card">
            <span className="kpi-label">Open Tickets</span>
            <span className="kpi-value">{metrics?.open_tickets ?? "—"}</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Active Critical</span>
            <span className="kpi-value critical">{metrics?.critical_tickets ?? "—"}</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Resolved / Closed</span>
            <span className="kpi-value emerald">{metrics?.resolved_tickets ?? "—"}</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">KB Runbooks</span>
            <span className="kpi-value">{metrics?.kb_articles ?? "—"}</span>
          </div>
        </section>

        {error && <div className="error-banner">{error}</div>}

        {tab === "copilot" && (
          <CopilotView
            threads={threads}
            activeThreadId={activeThreadId}
            messages={messages}
            sending={sending}
            onSelectThread={(id) => setActiveThreadId(id)}
            onNewThread={handleNewThread}
            onDeleteThread={handleDeleteThread}
            onSendMessage={handleSendMessage}
          />
        )}

        {tab === "tickets" && (
          <TicketsView
            tickets={tickets}
            onRefresh={loadTickets}
            onCreate={handleCreateTicket}
            onUpdateStatus={handleUpdateTicketStatus}
            onDelete={handleDeleteTicket}
          />
        )}

        {tab === "kb" && (
          <KnowledgeBaseView articles={articles} onSearch={loadKB} onCreate={handleCreateKB} />
        )}

        {tab === "blueprint" && <BlueprintView />}
      </main>
    </div>
  );
}
