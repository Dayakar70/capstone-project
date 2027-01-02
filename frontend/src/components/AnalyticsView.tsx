import { AlertTriangle, ArrowUpRight, BookOpen, CheckCircle2, Clock, Layers } from "lucide-react";
import type { KBArticle, Metrics, Ticket } from "../types";

interface Props {
  metrics: Metrics | null;
  tickets: Ticket[];
  articles: KBArticle[];
  onOpenTicket: (id: number) => void;
}

interface BarRow {
  label: string;
  count: number;
  color: string;
}

function HorizontalBars({ rows, total }: { rows: BarRow[]; total: number }) {
  const safeTotal = Math.max(total, 1);
  return (
    <div className="bar-list">
      {rows.map((row) => {
        const pct = Math.round((row.count / safeTotal) * 100);
        return (
          <div key={row.label} className="bar-row">
            <div className="bar-row-head">
              <span className="bar-label">{row.label}</span>
              <span className="bar-value">
                <strong>{row.count}</strong> <span className="bar-pct">({pct}%)</span>
              </span>
            </div>
            <div className="bar-track">
              <div
                className="bar-fill"
                style={{ width: `${row.count === 0 ? 0 : Math.max(pct, 4)}%`, background: row.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AnalyticsView({ metrics, tickets, articles, onOpenTicket }: Props) {
  const total = tickets.length;
  const openCount = tickets.filter((t) => t.status === "open").length;
  const inProgressCount = tickets.filter((t) => t.status === "in_progress").length;
  const resolvedCount = tickets.filter((t) => t.status === "resolved").length;
  const closedCount = tickets.filter((t) => t.status === "closed").length;
  const completedCount = resolvedCount + closedCount;
  const resolutionRate = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  const statusRows: BarRow[] = [
    { label: "Open", count: openCount, color: "#4f46e5" },
    { label: "In Progress", count: inProgressCount, color: "#d97706" },
    { label: "Resolved", count: resolvedCount, color: "#059669" },
    { label: "Closed", count: closedCount, color: "#64748b" },
  ];

  const priorityRows: BarRow[] = [
    { label: "Critical", count: tickets.filter((t) => t.priority === "critical").length, color: "#e11d48" },
    { label: "High", count: tickets.filter((t) => t.priority === "high").length, color: "#d97706" },
    { label: "Medium", count: tickets.filter((t) => t.priority === "medium").length, color: "#4f46e5" },
    { label: "Low", count: tickets.filter((t) => t.priority === "low").length, color: "#059669" },
  ];

  const categoryMap = new Map<string, number>();
  for (const t of tickets) {
    const key = (t.category || "uncategorized").toLowerCase();
    categoryMap.set(key, (categoryMap.get(key) ?? 0) + 1);
  }
  const palette = ["#4f46e5", "#0891b2", "#059669", "#d97706", "#e11d48", "#7c3aed"];
  const categoryRows: BarRow[] = Array.from(categoryMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([label, count], idx) => ({
      label: label.charAt(0).toUpperCase() + label.slice(1),
      count,
      color: palette[idx % palette.length],
    }));

  const urgentTickets = tickets
    .filter((t) => (t.priority === "critical" || t.priority === "high") && t.status !== "resolved" && t.status !== "closed")
    .slice(0, 5);

  const kbCategoryCount = new Set(articles.map((a) => a.category)).size;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (resolutionRate / 100) * circumference;

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Analytics &amp; Queue Insights</h2>
          <p className="panel-subtitle">Live operational breakdown computed from PostgreSQL tickets and runbooks</p>
        </div>
        <div className="analytics-pill-row">
          <span className="analytics-pill">
            <Layers size={13} /> {metrics?.total_tickets ?? total} Total Tickets
          </span>
          <span className="analytics-pill">
            <BookOpen size={13} /> {articles.length} Runbooks ({kbCategoryCount} domains)
          </span>
        </div>
      </div>

      <div className="analytics-grid">
        <section className="analytics-card gauge-card">
          <h3>Resolution Rate</h3>
          <div className="gauge-wrap">
            <svg viewBox="0 0 132 132" className="gauge-svg" aria-label={`Resolution rate ${resolutionRate}%`}>
              <circle cx="66" cy="66" r={radius} className="gauge-track" />
              <circle
                cx="66"
                cy="66"
                r={radius}
                className="gauge-fill"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="gauge-center">
              <strong>{resolutionRate}%</strong>
              <span>Completed</span>
            </div>
          </div>
          <div className="gauge-stats">
            <div>
              <CheckCircle2 size={14} className="text-emerald" />
              <span>{completedCount} resolved / closed</span>
            </div>
            <div>
              <Clock size={14} className="text-amber" />
              <span>{openCount + inProgressCount} active in queue</span>
            </div>
          </div>
        </section>

        <section className="analytics-card">
          <h3>Tickets by Status</h3>
          {total === 0 ? (
            <p className="empty-hint">No ticket records yet.</p>
          ) : (
            <HorizontalBars rows={statusRows} total={total} />
          )}
        </section>

        <section className="analytics-card">
          <h3>Tickets by Priority</h3>
          {total === 0 ? (
            <p className="empty-hint">No ticket records yet.</p>
          ) : (
            <HorizontalBars rows={priorityRows} total={total} />
          )}
        </section>

        <section className="analytics-card">
          <h3>Tickets by Category</h3>
          {categoryRows.length === 0 ? (
            <p className="empty-hint">No category data available yet.</p>
          ) : (
            <HorizontalBars rows={categoryRows} total={total} />
          )}
        </section>

        <section className="analytics-card analytics-span-2">
          <div className="escalation-head">
            <h3>
              <AlertTriangle size={16} className="text-rose" /> Active Escalations (Critical &amp; High)
            </h3>
            <span className="escalation-count">{urgentTickets.length} active</span>
          </div>
          {urgentTickets.length === 0 ? (
            <div className="all-clear-box">
              <CheckCircle2 size={18} />
              <span>All critical and high-priority tickets are resolved. Great work!</span>
            </div>
          ) : (
            <div className="escalation-list">
              {urgentTickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="escalation-item"
                  onClick={() => onOpenTicket(t.id)}
                >
                  <div className="escalation-main">
                    <div className="escalation-title">
                      <strong>#{t.id}</strong> {t.title}
                    </div>
                    <div className="escalation-meta">
                      <span className={`badge ${t.priority}`}>{t.priority}</span>
                      <span className="badge cat">{t.category}</span>
                      <span>Assignee: {t.assignee}</span>
                    </div>
                  </div>
                  <span className="escalation-open">
                    Inspect <ArrowUpRight size={14} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
