import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Bell, CheckCheck, Clock, UserX } from "lucide-react";
import type { Ticket } from "../types";

interface Props {
  tickets: Ticket[];
  onOpenTicket: (id: number) => void;
}

interface AlertItem {
  id: string;
  ticketId: number;
  tone: "critical" | "sla" | "customer";
  title: string;
  detail: string;
}

const SLA_HOURS: Record<string, number> = {
  critical: 1,
  high: 4,
  medium: 24,
  low: 72,
};

const READ_KEY = "smartsupport_read_alerts";

export function NotificationBell({ tickets, onOpenTicket }: Props) {
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(READ_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const alerts = useMemo<AlertItem[]>(() => {
    const out: AlertItem[] = [];
    const now = Date.now();
    const active = tickets.filter((t) => t.status !== "resolved" && t.status !== "closed");

    for (const t of active) {
      const targetH = SLA_HOURS[t.priority] ?? 24;
      const createdMs = new Date(t.created_at).getTime();
      const elapsedH = Number.isNaN(createdMs) ? 0 : (now - createdMs) / 3600000;

      if (elapsedH > targetH) {
        const ageLabel = elapsedH < 48 ? `${elapsedH.toFixed(1)}h` : `${Math.floor(elapsedH / 24)}d`;
        out.push({
          id: `sla-${t.id}`,
          ticketId: t.id,
          tone: "sla",
          title: `SLA Breached: #${t.id}`,
          detail: `${t.title} (${ageLabel} / ${targetH}h target)`,
        });
      } else if (t.priority === "critical") {
        out.push({
          id: `crit-${t.id}`,
          ticketId: t.id,
          tone: "critical",
          title: `Critical Ticket: #${t.id}`,
          detail: t.title,
        });
      }

      if (
        t.reporter_email &&
        (!t.assignee || t.assignee.trim().toLowerCase() === "unassigned")
      ) {
        out.push({
          id: `cust-${t.id}`,
          ticketId: t.id,
          tone: "customer",
          title: `Unassigned Customer Request: #${t.id}`,
          detail: `${t.title} • from ${t.reporter_email}`,
        });
      }
    }

    return out.slice(0, 12);
  }, [tickets]);

  const unreadCount = alerts.filter((a) => !readIds.includes(a.id)).length;

  function markAllRead() {
    const next = Array.from(new Set([...readIds, ...alerts.map((a) => a.id)]));
    setReadIds(next);
    try {
      window.localStorage.setItem(READ_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  function handleSelect(item: AlertItem) {
    if (!readIds.includes(item.id)) {
      const next = [...readIds, item.id];
      setReadIds(next);
      try {
        window.localStorage.setItem(READ_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    }
    setOpen(false);
    onOpenTicket(item.ticketId);
  }

  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="notif-btn"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications (${unreadCount} unread)`}
        title="Notifications & SLA alerts"
      >
        <Bell size={16} />
        {unreadCount > 0 && <span className="notif-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>}
      </button>

      {open && (
        <div className="notif-popover" role="menu" aria-label="Workspace notifications">
          <div className="notif-head">
            <strong>Alerts &amp; Updates</strong>
            {unreadCount > 0 && (
              <button type="button" className="notif-mark-btn" onClick={markAllRead}>
                <CheckCheck size={13} /> Mark all read
              </button>
            )}
          </div>

          <div className="notif-list">
            {alerts.length === 0 ? (
              <div className="notif-empty">All clear! No SLA breaches or unassigned requests.</div>
            ) : (
              alerts.map((item) => {
                const isRead = readIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`notif-item ${item.tone} ${isRead ? "read" : "unread"}`}
                    onClick={() => handleSelect(item)}
                  >
                    <span className="notif-icon">
                      {item.tone === "sla" ? (
                        <Clock size={14} />
                      ) : item.tone === "critical" ? (
                        <AlertTriangle size={14} />
                      ) : (
                        <UserX size={14} />
                      )}
                    </span>
                    <span className="notif-copy">
                      <strong>{item.title}</strong>
                      <small>{item.detail}</small>
                    </span>
                    {!isRead && <span className="notif-dot" aria-hidden="true" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
