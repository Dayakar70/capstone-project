import { useState } from "react";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import type { TeamMember, Ticket, TicketPriority } from "../types";

interface Props {
  tickets: Ticket[];
  teamMembers: TeamMember[];
  canAddMember?: boolean;
  canDeleteMember?: boolean;
  onAddMember: (payload: { name: string; role: string; email: string }) => Promise<boolean>;
  onDeleteMember: (member: TeamMember) => void;
  onOpenTicket: (id: number) => void;
}

const SLA_TARGETS_HOURS: Record<TicketPriority, { label: string; hours: number; color: string; bg: string }> = {
  critical: { label: "Critical", hours: 1, color: "#be123c", bg: "#fff1f2" },
  high: { label: "High", hours: 4, color: "#b45309", bg: "#fffbeb" },
  medium: { label: "Medium", hours: 24, color: "#4338ca", bg: "#eef2ff" },
  low: { label: "Low", hours: 72, color: "#047857", bg: "#ecfdf5" },
};

function getElapsedHours(iso: string): number {
  const created = new Date(iso).getTime();
  if (Number.isNaN(created)) return 0;
  return Math.max(0, (Date.now() - created) / (1000 * 60 * 60));
}

function formatDuration(hours: number): string {
  if (hours < 1) {
    return `${Math.max(1, Math.round(hours * 60))}m`;
  }
  if (hours < 48) {
    return `${hours.toFixed(hours < 10 ? 1 : 0)}h`;
  }
  return `${Math.floor(hours / 24)}d ${Math.round(hours % 24)}h`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

type SlaState = "on_track" | "at_risk" | "breached";

function evaluateSla(elapsedHours: number, targetHours: number): SlaState {
  if (elapsedHours > targetHours) return "breached";
  if (elapsedHours >= targetHours * 0.75) return "at_risk";
  return "on_track";
}

export function TeamSlaView({
  tickets,
  teamMembers,
  canAddMember = true,
  canDeleteMember = true,
  onAddMember,
  onDeleteMember,
  onOpenTicket,
}: Props) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("Support Engineer");
  const [newEmail, setNewEmail] = useState("");
  const [savingMember, setSavingMember] = useState(false);

  async function submitNewMember(e: React.FormEvent) {
    e.preventDefault();
    if (newName.trim().length < 2) return;
    setSavingMember(true);
    const ok = await onAddMember({
      name: newName.trim(),
      role: newRole.trim() || "Support Engineer",
      email: newEmail.trim(),
    });
    setSavingMember(false);
    if (ok) {
      setNewName("");
      setNewRole("Support Engineer");
      setNewEmail("");
      setShowAddForm(false);
    }
  }

  const activeTickets = tickets.filter((t) => t.status !== "resolved" && t.status !== "closed");

  const watchlist = activeTickets
    .map((t) => {
      const target = SLA_TARGETS_HOURS[t.priority].hours;
      const elapsed = getElapsedHours(t.created_at);
      const state = evaluateSla(elapsed, target);
      const ratio = elapsed / target;
      return { ticket: t, target, elapsed, state, ratio };
    })
    .sort((a, b) => b.ratio - a.ratio);

  const breachedCount = watchlist.filter((item) => item.state === "breached").length;
  const atRiskCount = watchlist.filter((item) => item.state === "at_risk").length;
  const onTrackCount = watchlist.filter((item) => item.state === "on_track").length;
  const slaCompliancePct =
    watchlist.length > 0 ? Math.round(((onTrackCount + atRiskCount) / watchlist.length) * 100) : 100;

  const avgAgeHours =
    activeTickets.length > 0
      ? watchlist.reduce((sum, item) => sum + item.elapsed, 0) / activeTickets.length
      : 0;

  // Combine saved team members + any legacy assignees from tickets
  const memberMap = new Map<
    string,
    {
      name: string;
      role?: string;
      email?: string;
      record?: TeamMember;
      total: number;
      open: number;
      inProgress: number;
      resolved: number;
      critical: number;
    }
  >();

  for (const tm of teamMembers) {
    memberMap.set(tm.name.toLowerCase(), {
      name: tm.name,
      role: tm.role,
      email: tm.email,
      record: tm,
      total: 0,
      open: 0,
      inProgress: 0,
      resolved: 0,
      critical: 0,
    });
  }

  for (const t of tickets) {
    const cleanName = t.assignee.trim() || "Unassigned";
    const key = cleanName.toLowerCase();
    const entry = memberMap.get(key) ?? {
      name: cleanName,
      total: 0,
      open: 0,
      inProgress: 0,
      resolved: 0,
      critical: 0,
    };
    entry.total += 1;
    if (t.status === "open") entry.open += 1;
    else if (t.status === "in_progress") entry.inProgress += 1;
    else entry.resolved += 1;
    if (t.priority === "critical" && t.status !== "resolved" && t.status !== "closed") {
      entry.critical += 1;
    }
    memberMap.set(key, entry);
  }

  const members = Array.from(memberMap.values()).sort(
    (a, b) =>
      b.open + b.inProgress - (a.open + a.inProgress) ||
      b.total - a.total ||
      a.name.localeCompare(b.name)
  );
  const maxMemberTotal = Math.max(...members.map((m) => m.total), 1);

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Team &amp; SLA Management</h2>
          <p className="panel-subtitle">Manage support assignees, monitor workload, and track SLA response targets</p>
        </div>
        <div className="analytics-pill-row" style={{ alignItems: "center" }}>
          <span className="analytics-pill">
            <Users size={13} /> {members.length} Assignees
          </span>
          <span className={`analytics-pill ${breachedCount > 0 ? "pill-rose" : "pill-emerald"}`}>
            {breachedCount > 0 ? <AlertTriangle size={13} /> : <ShieldCheck size={13} />}
            {slaCompliancePct}% Within SLA
          </span>
          <span className="analytics-pill">
            <Clock size={13} /> Avg Age: {formatDuration(avgAgeHours)}
          </span>
          {canAddMember && (
            <button type="button" className="btn btn-primary" onClick={() => setShowAddForm((v) => !v)}>
              <UserPlus size={15} /> Add Assignee
            </button>
          )}
        </div>
      </div>

      {showAddForm && (
        <form className="form-grid" onSubmit={submitNewMember}>
          <input
            className="input"
            placeholder="Full name (e.g. Kiran Kumar)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
            minLength={2}
          />
          <input
            className="input"
            placeholder="Role (e.g. Support Engineer, SRE)"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
          />
          <input
            className="input"
            type="email"
            placeholder="Email (optional)"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
          />
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={() => setShowAddForm(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingMember}>
              {savingMember ? "Saving..." : "Save Assignee"}
            </button>
          </div>
        </form>
      )}

      <div className="sla-section">
        <h3 className="section-heading">SLA Response Targets</h3>
        <div className="sla-policy-grid">
          {(["critical", "high", "medium", "low"] as TicketPriority[]).map((prio) => {
            const cfg = SLA_TARGETS_HOURS[prio];
            const items = watchlist.filter((w) => w.ticket.priority === prio);
            const prioBreached = items.filter((w) => w.state === "breached").length;
            const prioOnTrack = items.length - prioBreached;
            const healthPct = items.length === 0 ? 100 : Math.round((prioOnTrack / items.length) * 100);

            return (
              <div key={prio} className="sla-card" style={{ borderTopColor: cfg.color }}>
                <div className="sla-card-top">
                  <span className={`badge ${prio}`}>{cfg.label}</span>
                  <strong className="sla-target" style={{ color: cfg.color }}>
                    Target: {cfg.hours}h
                  </strong>
                </div>
                <div className="sla-metric-row">
                  <span className="sla-big">{items.length}</span>
                  <span className="sla-caption">active ticket{items.length === 1 ? "" : "s"}</span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${healthPct}%`,
                      background: prioBreached > 0 ? "#e11d48" : "#059669",
                    }}
                  />
                </div>
                <div className="sla-foot">
                  <span>{prioOnTrack} on track</span>
                  <span className={prioBreached > 0 ? "text-rose" : "text-emerald"}>
                    {prioBreached > 0 ? `${prioBreached} breached` : "No breaches"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="sla-two-col">
        <section className="analytics-card">
          <h3>
            <Users size={16} /> Team Workload
          </h3>
          {members.length === 0 ? (
            <p className="empty-hint">No assignees added yet. Click &ldquo;Add Assignee&rdquo; above.</p>
          ) : (
            <div className="member-list">
              {members.map((m) => {
                const openPct = (m.open / maxMemberTotal) * 100;
                const progPct = (m.inProgress / maxMemberTotal) * 100;
                const resPct = (m.resolved / maxMemberTotal) * 100;
                return (
                  <div key={m.name} className="member-row">
                    <div className="member-avatar" aria-hidden="true">
                      {getInitials(m.name)}
                    </div>
                    <div className="member-main">
                      <div className="member-top">
                        <div>
                          <strong>{m.name}</strong>
                          {m.role && <span className="member-role">{m.role}</span>}
                        </div>
                        <span className="member-counts">
                          <span>{m.open} open</span>
                          <span>• {m.inProgress} active</span>
                          <span>• {m.resolved} done</span>
                          {m.critical > 0 && <span className="badge critical">{m.critical} crit</span>}
                          {canDeleteMember && m.record && (
                            <button
                              type="button"
                              className="btn-danger"
                              aria-label={`Remove ${m.name}`}
                              title={`Remove ${m.name}`}
                              onClick={() => onDeleteMember(m.record!)}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </span>
                      </div>
                      <div className="stacked-bar">
                        {openPct > 0 && <span className="seg open" style={{ width: `${openPct}%` }} title={`Open: ${m.open}`} />}
                        {progPct > 0 && <span className="seg prog" style={{ width: `${progPct}%` }} title={`In Progress: ${m.inProgress}`} />}
                        {resPct > 0 && <span className="seg res" style={{ width: `${resPct}%` }} title={`Resolved/Closed: ${m.resolved}`} />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="stacked-legend">
            <span><i className="seg open" /> Open</span>
            <span><i className="seg prog" /> In Progress</span>
            <span><i className="seg res" /> Resolved / Closed</span>
          </div>
        </section>

        <section className="analytics-card">
          <div className="escalation-head">
            <h3>
              <Clock size={16} /> Active SLA Watchlist
            </h3>
            <span className="escalation-count">
              {breachedCount} breached • {atRiskCount} at risk
            </span>
          </div>
          {watchlist.length === 0 ? (
            <div className="all-clear-box">
              <CheckCircle2 size={18} />
              <span>All tickets are resolved — SLA queue is completely clear!</span>
            </div>
          ) : (
            <div className="escalation-list">
              {watchlist.map(({ ticket, target, elapsed, state }) => (
                <button
                  key={ticket.id}
                  type="button"
                  className="escalation-item"
                  onClick={() => onOpenTicket(ticket.id)}
                >
                  <div className="escalation-main">
                    <div className="escalation-title">
                      <strong>#{ticket.id}</strong> {ticket.title}
                    </div>
                    <div className="escalation-meta">
                      <span className={`badge ${ticket.priority}`}>{ticket.priority}</span>
                      <span>{ticket.assignee}</span>
                      <span>
                        Age: <strong>{formatDuration(elapsed)}</strong> / {target}h target
                      </span>
                    </div>
                  </div>
                  <div className="sla-item-right">
                    <span className={`sla-badge ${state}`}>
                      {state === "breached" ? "Breached" : state === "at_risk" ? "At Risk" : "On Track"}
                    </span>
                    <ArrowUpRight size={14} className="sla-arrow" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
