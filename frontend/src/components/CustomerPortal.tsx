import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  LogOut,
  MessageSquare,
  PlusCircle,
  Search,
  Send,
  Ticket as TicketIcon,
  X,
} from "lucide-react";
import { api } from "../api";
import type { AuthUser, KBArticle, Ticket, TicketComment, TicketPriority } from "../types";
import { ThemeToggle } from "./ThemeToggle";

interface Props {
  user: AuthUser;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
  onLogout: () => void;
  onToast: (tone: "success" | "info", msg: string) => void;
}

type PortalTab = "submit" | "tickets" | "help";

function parseSteps(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^\d+[.)]\s*/, ""));
}

const STATUS_STAGE: Record<string, number> = {
  open: 1,
  in_progress: 2,
  resolved: 3,
  closed: 3,
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

export function CustomerPortal({ user, theme = "light", onToggleTheme, onLogout, onToast }: Props) {
  const [tab, setTab] = useState<PortalTab>("submit");
  const [myTickets, setMyTickets] = useState<Ticket[]>([]);
  const [articles, setArticles] = useState<KBArticle[]>([]);
  const [query, setQuery] = useState("");
  const [activeArticle, setActiveArticle] = useState<KBArticle | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("access");
  const [priority, setPriority] = useState<TicketPriority>("medium");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [openThreadId, setOpenThreadId] = useState<number | null>(null);
  const [threadComments, setThreadComments] = useState<TicketComment[]>([]);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  async function toggleTicketConversation(ticketId: number) {
    if (openThreadId === ticketId) {
      setOpenThreadId(null);
      setThreadComments([]);
      return;
    }
    setOpenThreadId(ticketId);
    setReplyText("");
    try {
      setThreadComments(await api.listTicketComments(ticketId));
    } catch {
      setThreadComments([]);
    }
  }

  async function handleCustomerReply(e: React.FormEvent, ticketId: number) {
    e.preventDefault();
    if (!replyText.trim()) return;
    setSendingReply(true);
    try {
      const created = await api.addTicketComment(ticketId, {
        body: replyText.trim(),
        is_internal: false,
      });
      setThreadComments((prev) => [...prev, created]);
      setReplyText("");
      onToast("success", "Reply sent to support team.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reply");
    } finally {
      setSendingReply(false);
    }
  }

  const loadMyTickets = useCallback(async () => {
    setMyTickets(await api.listTickets());
  }, []);

  const loadHelp = useCallback(async (q?: string) => {
    setArticles(await api.listKB({ q: q || undefined }));
  }, []);

  useEffect(() => {
    Promise.all([loadMyTickets(), loadHelp()]).catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load portal data");
    });
  }, [loadMyTickets, loadHelp]);

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 3) return;
    setError(null);
    setSubmitting(true);
    try {
      const created = await api.createTicket({
        title: title.trim(),
        description: description.trim(),
        priority,
        category,
        assignee: "Unassigned",
      });
      setTitle("");
      setDescription("");
      setPriority("medium");
      await loadMyTickets();
      onToast("success", `Support request #${created.id} submitted!`);
      setTab("tickets");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit request");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="portal-shell">
      <header className="portal-header">
        <div className="portal-header-inner">
          <div className="portal-brand">
            <div className="brand-mark">AI</div>
            <div>
              <strong>SmartSupport Help Center</strong>
              <span>Customer Self-Service Portal</span>
            </div>
          </div>

          <nav className="portal-nav" aria-label="Portal navigation">
            <button
              type="button"
              className={`portal-nav-btn ${tab === "submit" ? "active" : ""}`}
              onClick={() => setTab("submit")}
            >
              <PlusCircle size={15} /> Submit Request
            </button>
            <button
              type="button"
              className={`portal-nav-btn ${tab === "tickets" ? "active" : ""}`}
              onClick={() => setTab("tickets")}
            >
              <TicketIcon size={15} /> My Tickets ({myTickets.length})
            </button>
            <button
              type="button"
              className={`portal-nav-btn ${tab === "help" ? "active" : ""}`}
              onClick={() => setTab("help")}
            >
              <BookOpen size={15} /> Help Center
            </button>
          </nav>

          <div className="portal-user">
            {onToggleTheme && <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />}
            <div className="portal-user-badge">
              <span className="portal-avatar">{user.name.charAt(0).toUpperCase()}</span>
              <div>
                <strong>{user.name}</strong>
                <span>Customer</span>
              </div>
            </div>
            <button type="button" className="btn" onClick={onLogout}>
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="portal-main">
        {error && <div className="error-banner" style={{ marginBottom: 16 }}>{error}</div>}

        {tab === "submit" && (
          <section className="portal-card portal-submit-card">
            <div className="portal-card-head">
              <h2>How can we help you today, {user.name}?</h2>
              <p>Submit a support request and our engineering team will pick it up right away.</p>
            </div>
            <form className="portal-form" onSubmit={handleSubmitTicket}>
              <label className="field-label">
                <span>Subject / Issue Summary</span>
                <input
                  className="input"
                  placeholder="e.g. Unable to sign in with MFA token"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  minLength={3}
                />
              </label>

              <div className="drawer-two-col">
                <label className="field-label">
                  <span>Category</span>
                  <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="access">Login &amp; Account Access</option>
                    <option value="network">VPN &amp; Connectivity</option>
                    <option value="database">Database &amp; Data</option>
                    <option value="cloud">Cloud &amp; API Errors</option>
                    <option value="security">SSL &amp; Security</option>
                    <option value="general">Other Request</option>
                  </select>
                </label>

                <label className="field-label">
                  <span>Impact / Priority</span>
                  <select
                    className="select"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                  >
                    <option value="low">Low — Minor question</option>
                    <option value="medium">Medium — Standard issue</option>
                    <option value="high">High — Work impaired</option>
                    <option value="critical">Critical — Complete outage</option>
                  </select>
                </label>
              </div>

              <label className="field-label">
                <span>Details</span>
                <textarea
                  className="textarea"
                  rows={5}
                  placeholder="Describe what happened, any error message, and when it started..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </label>

              <div className="portal-submit-foot">
                <span className="portal-email-note">Reporter: {user.email}</span>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  <Send size={15} /> {submitting ? "Submitting..." : "Submit Request"}
                </button>
              </div>
            </form>
          </section>
        )}

        {tab === "tickets" && (
          <section className="portal-card">
            <div className="portal-card-head portal-head-row">
              <div>
                <h2>My Support Requests</h2>
                <p>Live status updates directly from the SmartSupport engineering team.</p>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => setTab("submit")}>
                <PlusCircle size={15} /> New Request
              </button>
            </div>

            {myTickets.length === 0 ? (
              <div className="kb-empty">
                <TicketIcon size={24} />
                <p>You haven&apos;t submitted any support requests yet.</p>
              </div>
            ) : (
              <div className="portal-ticket-list">
                {myTickets.map((t) => {
                  const stage = STATUS_STAGE[t.status] ?? 1;
                  return (
                    <article key={t.id} className="portal-ticket-item">
                      <div className="portal-ticket-top">
                        <div>
                          <span className="portal-ticket-id">Ticket #{t.id}</span>
                          <h3>{t.title}</h3>
                          <p>{t.description}</p>
                        </div>
                        <div className="portal-ticket-badges">
                          <span className={`badge ${t.priority}`}>{t.priority}</span>
                          <span className="badge cat">{t.category}</span>
                        </div>
                      </div>

                      <div className="portal-progress" aria-label={`Status: ${t.status}`}>
                        <div className={`prog-step ${stage >= 1 ? "done" : ""}`}>
                          <span className="prog-dot" /> Submitted
                        </div>
                        <div className={`prog-line ${stage >= 2 ? "done" : ""}`} />
                        <div className={`prog-step ${stage >= 2 ? "done" : ""}`}>
                          <Clock size={12} /> In Progress
                        </div>
                        <div className={`prog-line ${stage >= 3 ? "done" : ""}`} />
                        <div className={`prog-step ${stage >= 3 ? "done" : ""}`}>
                          <CheckCircle2 size={12} /> {t.status === "closed" ? "Closed" : "Resolved"}
                        </div>
                        <button
                          type="button"
                          className="portal-reply-toggle"
                          onClick={() => void toggleTicketConversation(t.id)}
                        >
                          <MessageSquare size={13} />
                          {openThreadId === t.id ? "Hide Replies" : "View & Reply"}
                        </button>
                        <span className="portal-ticket-date">Updated {formatDate(t.updated_at)}</span>
                      </div>

                      {openThreadId === t.id && (
                        <div className="portal-comments-box">
                          {threadComments.length === 0 ? (
                            <p className="comments-empty">No updates yet. Send a message to our support team below.</p>
                          ) : (
                            <div className="comments-list">
                              {threadComments.map((c) => (
                                <div key={c.id} className={`comment-card ${c.author_role === "customer" ? "customer" : "public"}`}>
                                  <div className="comment-meta">
                                    <strong>{c.author_name}</strong>
                                    <span className="comment-role-tag">
                                      {c.author_role === "customer" ? "You" : "Support Team"}
                                    </span>
                                    <span className="comment-time">{formatDate(c.created_at)}</span>
                                  </div>
                                  <p className="comment-body">{c.body}</p>
                                </div>
                              ))}
                            </div>
                          )}
                          <form className="portal-reply-form" onSubmit={(e) => void handleCustomerReply(e, t.id)}>
                            <input
                              className="input"
                              placeholder="Write a reply to support..."
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                            />
                            <button type="submit" className="btn btn-primary" disabled={sendingReply || !replyText.trim()}>
                              <Send size={13} /> Send
                            </button>
                          </form>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === "help" && (
          <section className="portal-card">
            <div className="portal-card-head portal-head-row">
              <div>
                <h2>Self-Service Help Guides</h2>
                <p>Quick troubleshooting articles verified by our support team.</p>
              </div>
              <div style={{ position: "relative" }}>
                <input
                  className="input"
                  style={{ paddingLeft: 32, minWidth: 240 }}
                  placeholder="Search help articles..."
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    void loadHelp(e.target.value);
                  }}
                />
                <Search size={14} style={{ position: "absolute", left: 11, top: 11, color: "#64748b" }} />
              </div>
            </div>

            <div className="kb-grid-pro" style={{ padding: 0, marginTop: 18 }}>
              {articles.map((a) => (
                <article key={a.id} className="kb-card-pro" onClick={() => setActiveArticle(a)}>
                  <div className="kb-card-top">
                    <span className="badge cat">{a.category}</span>
                    <span className="kb-step-count">{parseSteps(a.content).length} steps</span>
                  </div>
                  <h3 className="kb-card-title">{a.title}</h3>
                  <p className="kb-card-summary">{a.summary}</p>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>

      {activeArticle && (
        <div className="drawer-backdrop" onClick={() => setActiveArticle(null)}>
          <aside
            className="drawer-panel kb-drawer-wide"
            role="dialog"
            aria-modal="true"
            aria-label={activeArticle.title}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header">
              <div>
                <div className="drawer-eyebrow">{activeArticle.category}</div>
                <h3>{activeArticle.title}</h3>
              </div>
              <button type="button" className="icon-btn" onClick={() => setActiveArticle(null)} aria-label="Close guide">
                <X size={18} />
              </button>
            </div>
            <div className="drawer-body">
              <p className="kb-reader-summary">{activeArticle.summary}</p>
              <ol className="kb-steps-list">
                {parseSteps(activeArticle.content).map((step, i) => (
                  <li key={i} className="kb-step-item">
                    <span className="kb-step-num">{i + 1}</span>
                    <span className="kb-step-text">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
