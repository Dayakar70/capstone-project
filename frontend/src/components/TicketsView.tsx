import { useEffect, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Lock, MessageSquare, Pencil, Plus, RefreshCw, Save, Send, Trash2, Users, X } from "lucide-react";
import { api, getAuthHeaders } from "../api";
import type { TeamMember, Ticket, TicketComment, TicketPriority, TicketStatus } from "../types";

interface TicketPatch {
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  category: string;
  assignee: string;
}

interface Props {
  tickets: Ticket[];
  teamMembers?: TeamMember[];
  canDelete?: boolean;
  canExport?: boolean;
  initialSelectedTicketId?: number | null;
  onClearInitialSelection?: () => void;
  presetFilter?: { status: string; priority: string; key: number } | null;
  onFilterChange?: (filters: { status: string; priority: string }) => void;
  onRefresh: (filters?: { status?: string; priority?: string; search?: string }) => void;
  onCreate: (payload: {
    title: string;
    description: string;
    priority: TicketPriority;
    category: string;
    assignee: string;
  }) => Promise<boolean>;
  onUpdate: (id: number, patch: Partial<TicketPatch>) => Promise<boolean>;
  onUpdateStatus: (id: number, status: TicketStatus) => Promise<void>;
  onBulkUpdate?: (ids: number[], patch: Partial<TicketPatch>) => Promise<void>;
  onBulkDelete?: (ids: number[]) => void;
  onDelete: (id: number) => void;
  onExportSuccess?: (count: number) => void;
}

const DEFAULT_MEMBERS = [
  "Priya Nair",
  "Rahul Menon",
  "Ananya Rao",
  "Vikram Singh",
  "Support Triage",
];

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TicketsView({
  tickets,
  teamMembers = [],
  canDelete = true,
  canExport = true,
  initialSelectedTicketId,
  onClearInitialSelection,
  presetFilter,
  onFilterChange,
  onRefresh,
  onCreate,
  onUpdate,
  onUpdateStatus,
  onBulkUpdate,
  onBulkDelete,
  onDelete,
  onExportSuccess,
}: Props) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TicketPriority>("medium");
  const [category, setCategory] = useState("database");
  const [assignee, setAssignee] = useState("Priya Nair");

  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [editDraft, setEditDraft] = useState<TicketPatch | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [comments, setComments] = useState<TicketComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [commentInternal, setCommentInternal] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkAssignee, setBulkAssignee] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  // Drop stale selections whenever tickets list changes
  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => tickets.some((t) => t.id === id)));
  }, [tickets]);

  const allVisibleSelected = tickets.length > 0 && selectedIds.length === tickets.length;

  function toggleSelectAll() {
    if (allVisibleSelected) setSelectedIds([]);
    else setSelectedIds(tickets.map((t) => t.id));
  }

  function toggleSelectOne(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function runBulkPatch(patch: Partial<TicketPatch>) {
    if (!onBulkUpdate || selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await onBulkUpdate(selectedIds, patch);
      setSelectedIds([]);
      setBulkAssignee("");
    } finally {
      setBulkBusy(false);
    }
  }

  useEffect(() => {
    if (!selectedTicket) {
      setComments([]);
      return;
    }
    api
      .listTicketComments(selectedTicket.id)
      .then(setComments)
      .catch(() => setComments([]));
  }, [selectedTicket]);

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicket || !commentText.trim()) return;
    setPostingComment(true);
    try {
      const created = await api.addTicketComment(selectedTicket.id, {
        body: commentText.trim(),
        is_internal: commentInternal,
      });
      setComments((prev) => [...prev, created]);
      setCommentText("");
    } finally {
      setPostingComment(false);
    }
  }

  useEffect(() => {
    if (!initialSelectedTicketId) return;
    const match = tickets.find((t) => t.id === initialSelectedTicketId);
    if (match) {
      openDrawer(match);
    }
    onClearInitialSelection?.();
  }, [initialSelectedTicketId, tickets, onClearInitialSelection]);

  useEffect(() => {
    if (!selectedTicket) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closeDrawer();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedTicket]);

  function openDrawer(t: Ticket) {
    setSelectedTicket(t);
    setEditDraft({
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      category: t.category,
      assignee: t.assignee,
    });
  }

  function closeDrawer() {
    setSelectedTicket(null);
    setEditDraft(null);
  }

  useEffect(() => {
    if (!presetFilter) return;
    setStatusFilter(presetFilter.status);
    setPriorityFilter(presetFilter.priority);
    setSearch("");
    onRefresh({
      status: presetFilter.status || undefined,
      priority: presetFilter.priority || undefined,
    });
  }, [presetFilter, onRefresh]);

  function applyFilters(nextStatus = statusFilter, nextPriority = priorityFilter, nextSearch = search) {
    onFilterChange?.({ status: nextStatus, priority: nextPriority });
    onRefresh({
      status: nextStatus || undefined,
      priority: nextPriority || undefined,
      search: nextSearch || undefined,
    });
  }

  async function submitNew(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 3) return;
    const ok = await onCreate({ title: title.trim(), description: description.trim(), priority, category, assignee });
    if (ok) {
      setTitle("");
      setDescription("");
      setShowForm(false);
    }
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicket || !editDraft || editDraft.title.trim().length < 3) return;
    setSavingEdit(true);
    const ok = await onUpdate(selectedTicket.id, {
      ...editDraft,
      title: editDraft.title.trim(),
      description: editDraft.description.trim(),
      category: editDraft.category.trim(),
      assignee: editDraft.assignee.trim(),
    });
    setSavingEdit(false);
    if (ok) {
      closeDrawer();
    }
  }

  async function handleExportExcel() {
    setExporting(true);
    try {
      const url = api.exportTicketsExcelUrl({
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        search: search || undefined,
      });
      const res = await fetch(url, { headers: getAuthHeaders() });
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objUrl;
      link.download = `smartsupport-tickets-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objUrl);
      onExportSuccess?.(tickets.length);
    } finally {
      setExporting(false);
    }
  }

  const assigneeOptions = Array.from(
    new Set([
      ...teamMembers.map((m) => m.name),
      ...DEFAULT_MEMBERS,
      ...tickets.map((t) => t.assignee).filter(Boolean),
    ])
  );

  return (
    <div className="panel">
      <datalist id="team-member-options">
        {assigneeOptions.map((member) => (
          <option key={member} value={member} />
        ))}
      </datalist>

      <div className="panel-header">
        <div>
          <h2 className="panel-title">Support Tickets</h2>
          <p className="panel-subtitle">Click any ticket row to inspect and edit full incident details</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            className="input"
            placeholder="Search tickets..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              applyFilters(statusFilter, priorityFilter, e.target.value);
            }}
          />
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              applyFilters(e.target.value, priorityFilter, search);
            }}
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
          <select
            className="select"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              applyFilters(statusFilter, e.target.value, search);
            }}
          >
            <option value="">All priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <button type="button" className="btn" onClick={() => applyFilters()} title="Refresh tickets" aria-label="Refresh tickets">
            <RefreshCw size={14} />
          </button>
          {canExport && (
            <button type="button" className="btn" onClick={handleExportExcel} disabled={tickets.length === 0 || exporting}>
              <FileSpreadsheet size={14} /> {exporting ? "Exporting..." : "Export Excel"}
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
            <Plus size={15} /> New Ticket
          </button>
        </div>
      </div>

      {showForm && (
        <form className="form-grid" onSubmit={submitNew}>
          <input
            className="input form-full"
            placeholder="Ticket title (min 3 characters)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <textarea
            className="textarea form-full"
            rows={2}
            placeholder="Description / impact details"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <select className="select" value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
          <input className="input" placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} />
          <input
            className="input"
            list="team-member-options"
            placeholder="Assignee"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
          />
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={() => setShowForm(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Ticket
            </button>
          </div>
        </form>
      )}

      {selectedIds.length > 0 && (
        <div className="bulk-action-bar" role="region" aria-label="Bulk ticket actions">
          <div className="bulk-count">
            <strong>{selectedIds.length}</strong> selected
          </div>
          <div className="bulk-controls">
            <select
              className="select bulk-select"
              value={bulkAssignee}
              onChange={(e) => setBulkAssignee(e.target.value)}
              aria-label="Select assignee for bulk assign"
            >
              <option value="">Assign to...</option>
              <option value="Unassigned">Unassigned</option>
              {assigneeOptions.map((member) => (
                <option key={member} value={member}>{member}</option>
              ))}
            </select>
            <button
              type="button"
              className="btn"
              disabled={!bulkAssignee || bulkBusy}
              onClick={() => void runBulkPatch({ assignee: bulkAssignee })}
            >
              <Users size={13} /> Assign
            </button>
            <button
              type="button"
              className="btn"
              disabled={bulkBusy}
              onClick={() => void runBulkPatch({ status: "in_progress" })}
            >
              In Progress
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={bulkBusy}
              onClick={() => void runBulkPatch({ status: "resolved" })}
            >
              <CheckCircle2 size={14} /> Mark Resolved
            </button>
            {canDelete && onBulkDelete && (
              <button
                type="button"
                className="btn btn-outline-danger"
                disabled={bulkBusy}
                onClick={() => {
                  const ids = [...selectedIds];
                  setSelectedIds([]);
                  onBulkDelete(ids);
                }}
              >
                <Trash2 size={13} /> Delete
              </button>
            )}
            <button type="button" className="icon-btn" onClick={() => setSelectedIds([])} aria-label="Clear selection">
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th className="checkbox-col">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAll}
                  aria-label="Select all visible tickets"
                />
              </th>
              <th>ID</th>
              <th>Title &amp; Details</th>
              <th>Priority</th>
              <th>Category</th>
              <th>Assignee</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {tickets.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", color: "#64748b", padding: 28 }}>
                  No tickets match the current filter.
                </td>
              </tr>
            ) : (
              tickets.map((t) => (
                <tr
                  key={t.id}
                  className={`ticket-row-clickable ${selectedIds.includes(t.id) ? "row-selected" : ""}`}
                  onClick={() => openDrawer(t)}
                >
                  <td className="checkbox-col" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(t.id)}
                      onChange={() => toggleSelectOne(t.id)}
                      aria-label={`Select ticket #${t.id}`}
                    />
                  </td>
                  <td><strong>#{t.id}</strong></td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{t.title}</div>
                    <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: 2 }}>{t.description}</div>
                  </td>
                  <td><span className={`badge ${t.priority}`}>{t.priority}</span></td>
                  <td><span className="badge cat">{t.category}</span></td>
                  <td>{t.assignee}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <select
                      className="select"
                      value={t.status}
                      onChange={(e) => onUpdateStatus(t.id, e.target.value as TicketStatus)}
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Inspect ticket"
                        title="Inspect & Edit"
                        onClick={() => openDrawer(t)}
                      >
                        <Pencil size={13} />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          className="btn-danger"
                          aria-label="Delete ticket"
                          onClick={() => onDelete(t.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedTicket && editDraft && (
        <div className="drawer-backdrop" onClick={closeDrawer}>
          <aside className="drawer-panel" role="dialog" aria-modal="true" aria-label={`Ticket #${selectedTicket.id}`} onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <div>
                <div className="drawer-eyebrow">Ticket #{selectedTicket.id}</div>
                <h3>Edit Incident Details</h3>
              </div>
              <button type="button" className="icon-btn" onClick={closeDrawer} aria-label="Close drawer">
                <X size={18} />
              </button>
            </div>
            <form className="drawer-body" onSubmit={submitEdit}>
              <label className="field-label">
                <span>Title</span>
                <input
                  className="input"
                  value={editDraft.title}
                  onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                  required
                  minLength={3}
                />
              </label>

              <label className="field-label">
                <span>Description</span>
                <textarea
                  className="textarea"
                  rows={5}
                  value={editDraft.description}
                  onChange={(e) => setEditDraft({ ...editDraft, description: e.target.value })}
                />
              </label>

              <div className="drawer-two-col">
                <label className="field-label">
                  <span>Status</span>
                  <select
                    className="select"
                    value={editDraft.status}
                    onChange={(e) => setEditDraft({ ...editDraft, status: e.target.value as TicketStatus })}
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </label>

                <label className="field-label">
                  <span>Priority</span>
                  <select
                    className="select"
                    value={editDraft.priority}
                    onChange={(e) => setEditDraft({ ...editDraft, priority: e.target.value as TicketPriority })}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </label>
              </div>

              <div className="drawer-two-col">
                <label className="field-label">
                  <span>Category</span>
                  <input
                    className="input"
                    value={editDraft.category}
                    onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value })}
                  />
                </label>

                <label className="field-label">
                  <span>Assignee</span>
                  <input
                    className="input"
                    list="team-member-options"
                    value={editDraft.assignee}
                    onChange={(e) => setEditDraft({ ...editDraft, assignee: e.target.value })}
                  />
                </label>
              </div>

              <div className="drawer-timestamps">
                <div><span>Created</span><strong>{formatDateTime(selectedTicket.created_at)}</strong></div>
                <div><span>Updated</span><strong>{formatDateTime(selectedTicket.updated_at)}</strong></div>
              </div>

              <div className="drawer-footer">
                {canDelete ? (
                  <button
                    type="button"
                    className="btn btn-outline-danger"
                    onClick={() => {
                      const id = selectedTicket.id;
                      closeDrawer();
                      onDelete(id);
                    }}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                ) : (
                  <span />
                )}
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn" onClick={closeDrawer}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                    <Save size={14} /> {savingEdit ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            </form>

            <section className="drawer-comments">
              <div className="comments-head">
                <MessageSquare size={14} />
                <strong>Conversation &amp; Notes ({comments.length})</strong>
              </div>
              {comments.length === 0 ? (
                <p className="comments-empty">No replies yet. Send a public update to the customer or add a private internal note.</p>
              ) : (
                <div className="comments-list">
                  {comments.map((c) => (
                    <div key={c.id} className={`comment-card ${c.is_internal ? "internal" : c.author_role === "customer" ? "customer" : "public"}`}>
                      <div className="comment-meta">
                        <strong>{c.author_name}</strong>
                        <span className="comment-role-tag">
                          {c.is_internal ? <><Lock size={10} /> Internal Note</> : c.author_role === "customer" ? "Customer" : "Public Reply"}
                        </span>
                        <span className="comment-time">{formatDateTime(c.created_at)}</span>
                      </div>
                      <p className="comment-body">{c.body}</p>
                    </div>
                  ))}
                </div>
              )}

              <form className="comment-form" onSubmit={handlePostComment}>
                <div className="comment-mode-toggle" role="tablist">
                  <button
                    type="button"
                    className={`mode-btn ${!commentInternal ? "active public" : ""}`}
                    onClick={() => setCommentInternal(false)}
                  >
                    Public Reply
                  </button>
                  <button
                    type="button"
                    className={`mode-btn ${commentInternal ? "active internal" : ""}`}
                    onClick={() => setCommentInternal(true)}
                  >
                    <Lock size={11} /> Internal Note
                  </button>
                </div>
                <textarea
                  className="textarea"
                  rows={2}
                  placeholder={
                    commentInternal
                      ? "Private note visible only to Admin, Lead & Agents..."
                      : "Reply visible to the customer in the Help Portal..."
                  }
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button type="submit" className="btn btn-primary" disabled={postingComment || !commentText.trim()}>
                    <Send size={13} /> {postingComment ? "Sending..." : commentInternal ? "Add Note" : "Send Reply"}
                  </button>
                </div>
              </form>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
