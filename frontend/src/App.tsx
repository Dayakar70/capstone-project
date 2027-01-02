import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  LogOut,
  Search,
  Sparkles,
  Ticket as TicketIcon,
  Users,
} from "lucide-react";
import { api, getAuthHeaders, getAuthToken, setAuthToken } from "./api";
import { AnalyticsView } from "./components/AnalyticsView";
import { AuthScreen } from "./components/AuthScreen";
import { CommandPalette } from "./components/CommandPalette";
import { ConfirmModal } from "./components/ConfirmModal";
import { CopilotView } from "./components/CopilotView";
import { CustomerPortal } from "./components/CustomerPortal";
import { KnowledgeBaseView } from "./components/KnowledgeBaseView";
import { NotificationBell } from "./components/NotificationBell";
import { TeamSlaView } from "./components/TeamSlaView";
import { TicketsView } from "./components/TicketsView";
import { ThemeToggle } from "./components/ThemeToggle";
import { ToastStack, type ToastItem, type ToastTone } from "./components/ToastStack";
import type {
  AuthUser,
  ChatMessage,
  ChatThread,
  KBArticle,
  Metrics,
  TeamMember,
  Ticket,
  TicketPriority,
  TicketStatus,
} from "./types";

type Tab = "copilot" | "tickets" | "kb" | "analytics" | "team";

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  action: () => Promise<void>;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  lead: "Support Lead",
  agent: "Support Agent",
  customer: "Customer",
};

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      const saved = window.localStorage.getItem("smartsupport_theme");
      if (saved === "dark" || saved === "light") return saved;
      return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      window.localStorage.setItem("smartsupport_theme", theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const [tab, setTab] = useState<Tab>("copilot");
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [articles, setArticles] = useState<KBArticle[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [ticketPreset, setTicketPreset] = useState<{ status: string; priority: string; key: number } | null>(null);
  const [activeKpiFilter, setActiveKpiFilter] = useState<{ status: string; priority: string }>({ status: "", priority: "" });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const presetKeyRef = useRef(1);
  const toastIdRef = useRef(1);

  // Global Ctrl+K / Cmd+K shortcut for Quick Command Palette
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        if (!currentUser || currentUser.role === "customer") return;
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentUser]);

  async function handleQuickExportExcel() {
    try {
      const res = await fetch(api.exportTicketsExcelUrl(), { headers: getAuthHeaders() });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `smartsupport-tickets-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      pushToast("success", "Exported formatted Excel (.xlsx) report.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    }
  }

  function navigateToTicketsFilter(status: string, priority: string) {
    const isSame =
      tab === "tickets" &&
      activeKpiFilter.status === status &&
      activeKpiFilter.priority === priority;
    const nextStatus = isSame ? "" : status;
    const nextPriority = isSame ? "" : priority;
    setTab("tickets");
    setActiveKpiFilter({ status: nextStatus, priority: nextPriority });
    setTicketPreset({ status: nextStatus, priority: nextPriority, key: presetKeyRef.current++ });
  }

  const pushToast = useCallback((tone: ToastTone, message: string) => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Restore existing session on initial load
  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthChecked(true);
      return;
    }
    api
      .getMe()
      .then((user) => setCurrentUser(user))
      .catch(() => {
        setAuthToken(null);
        setCurrentUser(null);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  const isStaff = Boolean(currentUser && currentUser.role !== "customer");
  const isAdmin = currentUser?.role === "admin";
  const isLeadOrAdmin = currentUser?.role === "admin" || currentUser?.role === "lead";

  const loadMetrics = useCallback(async () => {
    setMetrics(await api.getMetrics());
  }, []);

  const loadTickets = useCallback(async (filters?: { status?: string; priority?: string; search?: string }) => {
    setTickets(await api.listTickets(filters));
  }, []);

  const loadKB = useCallback(async (params?: { q?: string; category?: string }) => {
    setArticles(await api.listKB(params));
  }, []);

  const loadTeam = useCallback(async () => {
    setTeamMembers(await api.listTeam());
  }, []);

  const loadThreads = useCallback(async () => {
    const list = await api.listThreads();
    setThreads(list);
    return list;
  }, []);

  useEffect(() => {
    if (!currentUser || !isStaff) return;
    setError(null);
    Promise.all([loadMetrics(), loadTickets(), loadKB(), loadThreads(), loadTeam()])
      .then(([, , , threadList]) => {
        if (threadList.length > 0) {
          setActiveThreadId(threadList[0].id);
        } else {
          setActiveThreadId(null);
          setMessages([]);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to reach backend service"));
  }, [currentUser, isStaff, loadMetrics, loadTickets, loadKB, loadThreads, loadTeam]);

  useEffect(() => {
    if (!isStaff || !activeThreadId) {
      setMessages([]);
      return;
    }
    api
      .getThreadMessages(activeThreadId)
      .then(setMessages)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load thread history"));
  }, [isStaff, activeThreadId]);

  function handleAuthenticated(user: AuthUser) {
    setCurrentUser(user);
    setTab("copilot");
    setError(null);
    pushToast("success", `Signed in as ${user.name} (${ROLE_LABELS[user.role] ?? user.role}).`);
  }

  function handleLogout() {
    setAuthToken(null);
    setCurrentUser(null);
    setMetrics(null);
    setTickets([]);
    setArticles([]);
    setTeamMembers([]);
    setThreads([]);
    setActiveThreadId(null);
    setMessages([]);
    setError(null);
    pushToast("info", "Signed out.");
  }

  function handleNewThread() {
    setError(null);
    setActiveThreadId(null);
    setMessages([]);
    pushToast("info", "Ready for a new conversation — send a message to save it.");
  }

  async function handleRenameThread(id: string, title: string): Promise<boolean> {
    setError(null);
    try {
      await api.renameThread(id, title);
      await loadThreads();
      pushToast("success", "Thread renamed.");
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to rename thread";
      setError(msg);
      return false;
    }
  }

  function requestClearAllThreads() {
    setPendingConfirm({
      title: "Clear all conversations?",
      message: `This will permanently delete all ${threads.length} saved thread(s) and message history.`,
      confirmLabel: "Clear All",
      action: async () => {
        setError(null);
        try {
          await api.clearAllThreads();
          setThreads([]);
          setActiveThreadId(null);
          setMessages([]);
          await loadMetrics();
          pushToast("success", "Cleared all conversation threads.");
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Failed to clear threads";
          setError(msg);
        }
      },
    });
  }

  function requestDeleteThread(id: string) {
    const thread = threads.find((t) => t.id === id);
    setPendingConfirm({
      title: "Delete conversation thread?",
      message: `This will permanently remove "${thread?.title ?? "this thread"}" and its saved message history.`,
      confirmLabel: "Delete Thread",
      action: async () => {
        setError(null);
        try {
          await api.deleteThread(id);
          const updated = await loadThreads();
          await loadMetrics();
          if (activeThreadId === id) {
            setActiveThreadId(updated[0]?.id ?? null);
          }
          pushToast("success", "Conversation thread deleted.");
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Failed to delete thread";
          setError(msg);
        }
      },
    });
  }

  async function handleSendMessage(text: string, forceNewThread = false) {
    setError(null);
    if (forceNewThread) {
      setActiveThreadId(null);
      setMessages([]);
    }
    setPendingMessage(text);
    setSending(true);
    try {
      const resp = await api.sendChat({
        thread_id: forceNewThread ? null : activeThreadId,
        message: text,
      });
      setActiveThreadId(resp.thread_id);
      const [history] = await Promise.all([
        api.getThreadMessages(resp.thread_id),
        loadThreads(),
        loadTickets(),
        loadMetrics(),
      ]);
      setMessages(history);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Chat request failed";
      setError(msg);
    } finally {
      setPendingMessage(null);
      setSending(false);
    }
  }

  async function handleCopyReply(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      pushToast("info", "Copied to clipboard.");
    } catch {
      pushToast("error", "Could not copy automatically.");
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
      const created = await api.createTicket(payload);
      await Promise.all([loadTickets(), loadMetrics()]);
      pushToast("success", `Ticket #${created.id} created.`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create ticket";
      setError(msg);
      return false;
    }
  }

  async function handleUpdateTicket(
    id: number,
    patch: Partial<{
      title: string;
      description: string;
      status: TicketStatus;
      priority: TicketPriority;
      category: string;
      assignee: string;
    }>
  ): Promise<boolean> {
    setError(null);
    try {
      await api.updateTicket(id, patch);
      await Promise.all([loadTickets(), loadMetrics()]);
      pushToast("success", `Ticket #${id} updated.`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update ticket";
      setError(msg);
      return false;
    }
  }

  async function handleUpdateTicketStatus(id: number, status: TicketStatus) {
    setError(null);
    try {
      await api.updateTicket(id, { status });
      await Promise.all([loadTickets(), loadMetrics()]);
      pushToast("success", `Ticket #${id} marked ${status.replace("_", " ")}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update ticket status";
      setError(msg);
    }
  }

  async function handleBulkUpdateTickets(
    ids: number[],
    patch: Partial<{ status: TicketStatus; assignee: string; priority: TicketPriority }>
  ) {
    setError(null);
    try {
      await Promise.all(ids.map((id) => api.updateTicket(id, patch)));
      await Promise.all([loadTickets(), loadMetrics()]);
      pushToast("success", `Updated ${ids.length} selected ticket(s).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Bulk update failed";
      setError(msg);
    }
  }

  function requestBulkDeleteTickets(ids: number[]) {
    setPendingConfirm({
      title: `Delete ${ids.length} selected ticket(s)?`,
      message: `This will permanently delete ticket(s) ${ids.map((id) => `#${id}`).join(", ")} and their comments.`,
      confirmLabel: `Delete ${ids.length}`,
      action: async () => {
        setError(null);
        try {
          await Promise.all(ids.map((id) => api.deleteTicket(id)));
          await Promise.all([loadTickets(), loadMetrics()]);
          pushToast("success", `Deleted ${ids.length} ticket(s).`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Bulk delete failed";
          setError(msg);
        }
      },
    });
  }

  function requestDeleteTicket(id: number) {
    const ticket = tickets.find((t) => t.id === id);
    setPendingConfirm({
      title: `Delete Ticket #${id}?`,
      message: `Are you sure you want to permanently delete "${ticket?.title ?? `Ticket #${id}`}"?`,
      confirmLabel: "Delete Ticket",
      action: async () => {
        setError(null);
        try {
          await api.deleteTicket(id);
          await Promise.all([loadTickets(), loadMetrics()]);
          pushToast("success", `Ticket #${id} deleted.`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Failed to delete ticket";
          setError(msg);
        }
      },
    });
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
      const created = await api.createKB(payload);
      await Promise.all([loadKB(), loadMetrics()]);
      pushToast("success", `Runbook "${created.title}" published.`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create KB article";
      setError(msg);
      return false;
    }
  }

  async function handleUpdateKB(
    id: number,
    patch: Partial<{ title: string; category: string; summary: string; content: string; tags: string }>
  ): Promise<boolean> {
    setError(null);
    try {
      await api.updateKB(id, patch);
      await loadKB();
      pushToast("success", "Runbook updated.");
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update runbook";
      setError(msg);
      return false;
    }
  }

  function requestDeleteKB(article: KBArticle) {
    setPendingConfirm({
      title: "Delete runbook?",
      message: `Are you sure you want to permanently remove "${article.title}" from the Knowledge Base?`,
      confirmLabel: "Delete Runbook",
      action: async () => {
        setError(null);
        try {
          await api.deleteKB(article.id);
          await Promise.all([loadKB(), loadMetrics()]);
          pushToast("success", `Deleted "${article.title}".`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Failed to delete runbook";
          setError(msg);
        }
      },
    });
  }

  function handleAskCopilotFromKB(prompt: string) {
    setTab("copilot");
    void handleSendMessage(prompt, true);
  }

  function handleOpenTicketFromAnalytics(id: number) {
    setSelectedTicketId(id);
    setTab("tickets");
  }

  async function handleAddMember(payload: { name: string; role: string; email: string }): Promise<boolean> {
    setError(null);
    try {
      const created = await api.createTeamMember(payload);
      await loadTeam();
      pushToast("success", `Added ${created.name} to the team.`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to add team member";
      setError(msg);
      return false;
    }
  }

  function requestDeleteMember(member: TeamMember) {
    setPendingConfirm({
      title: `Remove ${member.name}?`,
      message: `Remove "${member.name}" from saved assignees? Existing tickets assigned to them will remain untouched.`,
      confirmLabel: "Remove",
      action: async () => {
        setError(null);
        try {
          await api.deleteTeamMember(member.id);
          await loadTeam();
          pushToast("success", `Removed ${member.name} from saved assignees.`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Failed to remove team member";
          setError(msg);
        }
      },
    });
  }

  if (!authChecked) {
    return (
      <div className="auth-loading">
        <div className="brand-mark">AI</div>
        <span>Loading SmartSupport AI...</span>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <AuthScreen onAuthenticated={handleAuthenticated} theme={theme} onToggleTheme={toggleTheme} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (currentUser.role === "customer") {
    return (
      <>
        <CustomerPortal
          user={currentUser}
          theme={theme}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onToast={(tone, msg) => pushToast(tone, msg)}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const connectionState: "online" | "offline" | "connecting" = metrics
    ? "online"
    : error
      ? "offline"
      : "connecting";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">AI</div>
          <div>
            <h1>SmartSupport AI</h1>
            <span>Intelligent Support Operations</span>
          </div>
        </div>

        <nav className="nav-list" aria-label="Primary navigation">
          <div className="nav-section-label">Workspace</div>
          <button
            type="button"
            className={`nav-btn ${tab === "copilot" ? "active" : ""}`}
            onClick={() => setTab("copilot")}
          >
            <Sparkles size={17} /> Ask AI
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
          {isLeadOrAdmin && (
            <>
              <div className="nav-section-label" style={{ marginTop: 14 }}>Operations</div>
              <button
                type="button"
                className={`nav-btn ${tab === "analytics" ? "active" : ""}`}
                onClick={() => setTab("analytics")}
              >
                <BarChart3 size={17} /> Analytics
              </button>
              <button
                type="button"
                className={`nav-btn ${tab === "team" ? "active" : ""}`}
                onClick={() => setTab("team")}
              >
                <Users size={17} /> Team &amp; SLA
              </button>
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          {(() => {
            const total = metrics?.total_tickets ?? 0;
            const resolved = metrics?.resolved_tickets ?? 0;
            const resPct = total > 0 ? Math.round((resolved / total) * 100) : 0;
            const crit = metrics?.critical_tickets ?? 0;
            return (
              <div className={`status-widget pro-queue-widget ${connectionState}`}>
                <div className="status-widget-head">
                  <span className={`status-dot ${connectionState}`} />
                  <span>
                    {connectionState === "online"
                      ? "All Systems Live"
                      : connectionState === "offline"
                        ? "Service Offline"
                        : "Syncing..."}
                  </span>
                </div>
                {connectionState === "online" ? (
                  <>
                    <div className="mini-res-row">
                      <span>Resolution Rate</span>
                      <strong>{resPct}%</strong>
                    </div>
                    <div className="mini-progress-track">
                      <div className="mini-progress-fill" style={{ width: `${resPct}%` }} />
                    </div>
                    <div className="mini-stat-pills">
                      <button
                        type="button"
                        className="mini-pill"
                        onClick={() => navigateToTicketsFilter("open", "")}
                        title="View open tickets"
                      >
                        {metrics?.open_tickets ?? 0} Open
                      </button>
                      <button
                        type="button"
                        className={`mini-pill ${crit > 0 ? "crit" : "ok"}`}
                        onClick={() => navigateToTicketsFilter("open", "critical")}
                        title="View active critical tickets"
                      >
                        {crit} Critical
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="status-hint">
                    {connectionState === "offline"
                      ? "Start the API server to reconnect."
                      : "Loading live queue health..."}
                  </p>
                )}
              </div>
            );
          })()}

          <div className="profile-card">
            <div className="profile-avatar" aria-hidden="true">
              {currentUser.name.trim().charAt(0).toUpperCase() || "S"}
            </div>
            <div className="profile-info">
              <strong>{currentUser.name}</strong>
              <span className={`role-chip role-${currentUser.role}`}>
                {ROLE_LABELS[currentUser.role] ?? currentUser.role}
              </span>
            </div>
            <div className="profile-actions-row">
              {isAdmin && (
                <a
                  href="/docs"
                  target="_blank"
                  rel="noreferrer"
                  className="profile-action"
                  title="Open API Docs"
                  aria-label="API Docs"
                >
                  <ExternalLink size={14} />
                </a>
              )}
              <button
                type="button"
                className="profile-action logout-btn"
                title="Sign Out"
                aria-label="Sign Out"
                onClick={handleLogout}
              >
                <LogOut size={14} />
              </button>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-area">
        {(() => {
          const headerMeta: Record<Tab, { eyebrow: string; title: string; subtitle: string; showKpis: boolean }> = {
            copilot: {
              eyebrow: "AI Support Assistant",
              title: "Ask AI",
              subtitle: "Get instant runbook guidance, manage tickets, and check live SLA status.",
              showKpis: false,
            },
            tickets: {
              eyebrow: "Ticket Queue",
              title: "Support Tickets",
              subtitle: "Track, triage, assign, and resolve customer and internal incidents.",
              showKpis: true,
            },
            kb: {
              eyebrow: "Self-Service Library",
              title: "Knowledge Base",
              subtitle: "Verified engineering runbooks and step-by-step troubleshooting guides.",
              showKpis: false,
            },
            analytics: {
              eyebrow: "Executive Overview",
              title: `Good to see you, ${currentUser.name}`,
              subtitle: "Monitor support demand, resolution speed, and critical escalations.",
              showKpis: true,
            },
            team: {
              eyebrow: "Operations & SLA",
              title: "Team & SLA",
              subtitle: "Balance team workload, track response targets, and prevent breaches.",
              showKpis: false,
            },
          };
          const activeMeta = headerMeta[tab];

          return (
            <>
              <header className="workspace-header">
                <div>
                  <div className="workspace-eyebrow">
                    <span className="live-dot" />
                    {activeMeta.eyebrow}
                  </div>
                  <h2>{activeMeta.title}</h2>
                  <p>{activeMeta.subtitle}</p>
                </div>
                <div className="workspace-header-right">
                  <button
                    type="button"
                    className="cmd-trigger-btn"
                    onClick={() => setPaletteOpen(true)}
                    title="Quick search"
                  >
                    <Search size={14} />
                    <span>Search…</span>
                  </button>
                  <NotificationBell tickets={tickets} onOpenTicket={handleOpenTicketFromAnalytics} />
                  <ThemeToggle theme={theme} onToggle={toggleTheme} />
                  <div className="header-status">
                    <span className={`status-icon ${connectionState}`}><Activity size={16} /></span>
                    <div>
                      <strong>
                        {connectionState === "online"
                          ? "System operational"
                          : connectionState === "offline"
                            ? "Connection unavailable"
                            : "Connecting to workspace"}
                      </strong>
                      <span>
                        {connectionState === "online"
                          ? "All support services online"
                          : connectionState === "offline"
                            ? "Waiting for backend service"
                            : "Syncing tickets and runbooks..."}
                      </span>
                    </div>
                  </div>
                </div>
              </header>

              {activeMeta.showKpis && (
                <section className="kpi-grid" aria-label="Dashboard metrics">
                  <button
                    type="button"
                    className={`kpi-card kpi-card-btn ${tab === "tickets" && activeKpiFilter.status === "open" && !activeKpiFilter.priority ? "kpi-active-indigo" : ""}`}
                    onClick={() => navigateToTicketsFilter("open", "")}
                    title="Filter open tickets"
                  >
                    <span className="kpi-icon indigo"><TicketIcon size={18} /></span>
                    <span className="kpi-label">Open Tickets</span>
                    <span className="kpi-value">{metrics?.open_tickets ?? "—"}</span>
                    <span className="kpi-detail">Click to view open queue</span>
                  </button>
                  <button
                    type="button"
                    className={`kpi-card kpi-card-btn ${tab === "tickets" && activeKpiFilter.priority === "critical" ? "kpi-active-rose" : ""}`}
                    onClick={() => navigateToTicketsFilter("open", "critical")}
                    title="Filter active critical tickets"
                  >
                    <span className="kpi-icon rose"><AlertTriangle size={18} /></span>
                    <span className="kpi-label">Active Critical</span>
                    <span className="kpi-value critical">{metrics?.critical_tickets ?? "—"}</span>
                    <span className="kpi-detail">Click to inspect critical</span>
                  </button>
                  <button
                    type="button"
                    className={`kpi-card kpi-card-btn ${tab === "tickets" && activeKpiFilter.status === "resolved" ? "kpi-active-emerald" : ""}`}
                    onClick={() => navigateToTicketsFilter("resolved", "")}
                    title="Filter resolved tickets"
                  >
                    <span className="kpi-icon emerald"><CheckCircle2 size={18} /></span>
                    <span className="kpi-label">Resolved / Closed</span>
                    <span className="kpi-value emerald">{metrics?.resolved_tickets ?? "—"}</span>
                    <span className="kpi-detail">Click to view completed</span>
                  </button>
                  <button
                    type="button"
                    className="kpi-card kpi-card-btn"
                    onClick={() => setTab("kb")}
                    title="Open Knowledge Base"
                  >
                    <span className="kpi-icon cyan"><BookOpen size={18} /></span>
                    <span className="kpi-label">KB Runbooks</span>
                    <span className="kpi-value">{metrics?.kb_articles ?? "—"}</span>
                    <span className="kpi-detail">Click to browse runbooks</span>
                  </button>
                </section>
              )}
            </>
          );
        })()}

        {error && <div className="error-banner">{error}</div>}

        {tab === "copilot" && (
          <CopilotView
            threads={threads}
            activeThreadId={activeThreadId}
            messages={messages}
            pendingMessage={pendingMessage}
            sending={sending}
            userName={currentUser.name}
            canClearAll={isLeadOrAdmin}
            onSelectThread={(id) => setActiveThreadId(id)}
            onNewThread={handleNewThread}
            onRenameThread={handleRenameThread}
            onDeleteThread={requestDeleteThread}
            onClearAllThreads={requestClearAllThreads}
            onSendMessage={(text) => void handleSendMessage(text)}
            onCopyReply={handleCopyReply}
          />
        )}

        {tab === "tickets" && (
          <TicketsView
            tickets={tickets}
            teamMembers={teamMembers}
            canDelete={isAdmin}
            canExport={isLeadOrAdmin}
            initialSelectedTicketId={selectedTicketId}
            onClearInitialSelection={() => setSelectedTicketId(null)}
            presetFilter={ticketPreset}
            onFilterChange={setActiveKpiFilter}
            onRefresh={loadTickets}
            onCreate={handleCreateTicket}
            onUpdate={handleUpdateTicket}
            onUpdateStatus={handleUpdateTicketStatus}
            onBulkUpdate={handleBulkUpdateTickets}
            onBulkDelete={requestBulkDeleteTickets}
            onDelete={requestDeleteTicket}
            onExportSuccess={(count) => pushToast("success", `Exported ${count} ticket(s) as formatted Excel (.xlsx).`)}
          />
        )}

        {tab === "kb" && (
          <KnowledgeBaseView
            articles={articles}
            canEdit={isLeadOrAdmin}
            canDelete={isAdmin}
            onSearch={loadKB}
            onCreate={handleCreateKB}
            onUpdate={handleUpdateKB}
            onDelete={requestDeleteKB}
            onCopySteps={handleCopyReply}
            onAskCopilot={handleAskCopilotFromKB}
          />
        )}

        {tab === "analytics" && isLeadOrAdmin && (
          <AnalyticsView
            metrics={metrics}
            tickets={tickets}
            articles={articles}
            onOpenTicket={handleOpenTicketFromAnalytics}
          />
        )}

        {tab === "team" && isLeadOrAdmin && (
          <TeamSlaView
            tickets={tickets}
            teamMembers={teamMembers}
            canAddMember={isLeadOrAdmin}
            canDeleteMember={isAdmin}
            onAddMember={handleAddMember}
            onDeleteMember={requestDeleteMember}
            onOpenTicket={handleOpenTicketFromAnalytics}
          />
        )}
      </main>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        tickets={tickets}
        articles={articles}
        theme={theme}
        isLeadOrAdmin={isLeadOrAdmin}
        onNavigate={(nextTab) => setTab(nextTab)}
        onOpenTicket={handleOpenTicketFromAnalytics}
        onNewChat={() => {
          setTab("copilot");
          handleNewThread();
        }}
        onToggleTheme={toggleTheme}
        onExportExcel={() => void handleQuickExportExcel()}
        onLogout={handleLogout}
      />

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ""}
        message={pendingConfirm?.message ?? ""}
        confirmLabel={pendingConfirm?.confirmLabel ?? "Delete"}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const run = pendingConfirm?.action;
          setPendingConfirm(null);
          if (run) void run();
        }}
      />
    </div>
  );
}
