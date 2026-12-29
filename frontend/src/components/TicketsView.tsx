import { useState } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import type { Ticket, TicketPriority, TicketStatus } from "../types";

interface Props {
  tickets: Ticket[];
  onRefresh: (filters?: { status?: string; priority?: string; search?: string }) => void;
  onCreate: (payload: {
    title: string;
    description: string;
    priority: TicketPriority;
    category: string;
    assignee: string;
  }) => Promise<boolean>;
  onUpdateStatus: (id: number, status: TicketStatus) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export function TicketsView({ tickets, onRefresh, onCreate, onUpdateStatus, onDelete }: Props) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TicketPriority>("medium");
  const [category, setCategory] = useState("database");
  const [assignee, setAssignee] = useState("Member A");

  function applyFilters(nextStatus = statusFilter, nextPriority = priorityFilter, nextSearch = search) {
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

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Support Tickets (PostgreSQL)</h2>
          <p className="panel-subtitle">Synced directly with FastAPI REST API and LangGraph <code>manage_tickets</code> tool</p>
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
          <button type="button" className="btn" onClick={() => applyFilters()}>
            <RefreshCw size={14} />
          </button>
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
          <input className="input" placeholder="Assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)} />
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

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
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
                <td colSpan={7} style={{ textAlign: "center", color: "#64748b", padding: 28 }}>
                  No tickets match the current filter.
                </td>
              </tr>
            ) : (
              tickets.map((t) => (
                <tr key={t.id}>
                  <td><strong>#{t.id}</strong></td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{t.title}</div>
                    <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: 2 }}>{t.description}</div>
                  </td>
                  <td><span className={`badge ${t.priority}`}>{t.priority}</span></td>
                  <td><span className="badge cat">{t.category}</span></td>
                  <td>{t.assignee}</td>
                  <td>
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
                  <td>
                    <button type="button" className="btn-danger" aria-label="Delete ticket" onClick={() => onDelete(t.id)}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
