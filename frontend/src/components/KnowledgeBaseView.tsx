import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  Cloud,
  Copy,
  Database,
  KeyRound,
  Network,
  Pencil,
  Plus,
  Save,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type { KBArticle } from "../types";

interface KBPatch {
  title: string;
  category: string;
  summary: string;
  content: string;
  tags: string;
}

interface Props {
  articles: KBArticle[];
  canEdit?: boolean;
  canDelete?: boolean;
  onSearch: (params?: { q?: string; category?: string }) => void;
  onCreate: (payload: {
    slug: string;
    title: string;
    category: string;
    summary: string;
    content: string;
    tags: string;
  }) => Promise<boolean>;
  onUpdate: (id: number, patch: Partial<KBPatch>) => Promise<boolean>;
  onDelete: (article: KBArticle) => void;
  onCopySteps: (text: string) => void;
  onAskCopilot: (prompt: string) => void;
}

const CATEGORIES = ["", "database", "network", "infrastructure", "security", "cloud", "access"];

const CATEGORY_META: Record<string, { label: string; bg: string; color: string; Icon: typeof BookOpen }> = {
  database: { label: "Database", bg: "#eef2ff", color: "#4338ca", Icon: Database },
  network: { label: "Network", bg: "#ecfeff", color: "#0e7490", Icon: Network },
  infrastructure: { label: "Infrastructure", bg: "#f5f3ff", color: "#6d28d9", Icon: Server },
  security: { label: "Security", bg: "#fff1f2", color: "#be123c", Icon: ShieldCheck },
  cloud: { label: "Cloud", bg: "#fffbeb", color: "#b45309", Icon: Cloud },
  access: { label: "Access", bg: "#ecfdf5", color: "#047857", Icon: KeyRound },
};

function getCategoryMeta(cat: string) {
  const key = cat.toLowerCase();
  return CATEGORY_META[key] ?? {
    label: cat ? cat.charAt(0).toUpperCase() + cat.slice(1) : "General",
    bg: "#f1f5f9",
    color: "#334155",
    Icon: BookOpen,
  };
}

function parseSteps(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^\d+[.)]\s*/, ""));
}

function parseTags(raw: string): string[] {
  return raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export function KnowledgeBaseView({
  articles,
  canEdit = true,
  canDelete = true,
  onSearch,
  onCreate,
  onUpdate,
  onDelete,
  onCopySteps,
  onAskCopilot,
}: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [activeArticle, setActiveArticle] = useState<KBArticle | null>(null);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState<KBPatch | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [copiedSteps, setCopiedSteps] = useState(false);

  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [artCategory, setArtCategory] = useState("infrastructure");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");

  useEffect(() => {
    if (!activeArticle) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closeDrawer();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeArticle]);

  function openArticle(article: KBArticle) {
    setActiveArticle(article);
    setEditing(false);
    setEditDraft({
      title: article.title,
      category: article.category,
      summary: article.summary,
      content: article.content,
      tags: article.tags,
    });
    setCopiedSteps(false);
  }

  function closeDrawer() {
    setActiveArticle(null);
    setEditing(false);
    setEditDraft(null);
  }

  function selectCategory(next: string) {
    setCategory(next);
    onSearch({ q: query || undefined, category: next || undefined });
  }

  async function submitNew(e: React.FormEvent) {
    e.preventDefault();
    const ok = await onCreate({
      slug: slug.trim().toLowerCase(),
      title: title.trim(),
      category: artCategory,
      summary: summary.trim(),
      content: content.trim(),
      tags: tags.trim(),
    });
    if (ok) {
      setSlug("");
      setTitle("");
      setSummary("");
      setContent("");
      setTags("");
      setShowForm(false);
    }
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeArticle || !editDraft) return;
    setSavingEdit(true);
    const ok = await onUpdate(activeArticle.id, {
      title: editDraft.title.trim(),
      category: editDraft.category,
      summary: editDraft.summary.trim(),
      content: editDraft.content.trim(),
      tags: editDraft.tags.trim(),
    });
    setSavingEdit(false);
    if (ok) {
      setActiveArticle({
        ...activeArticle,
        ...editDraft,
        title: editDraft.title.trim(),
        summary: editDraft.summary.trim(),
        content: editDraft.content.trim(),
        tags: editDraft.tags.trim(),
      });
      setEditing(false);
    }
  }

  function handleCopy(article: KBArticle) {
    onCopySteps(article.content);
    setCopiedSteps(true);
    window.setTimeout(() => setCopiedSteps(false), 1600);
  }

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Knowledge Base Runbooks</h2>
          <p className="panel-subtitle">Structured troubleshooting playbooks powered by PostgreSQL and AI Copilot</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ position: "relative" }}>
            <input
              className="input"
              style={{ paddingLeft: 32, minWidth: 230 }}
              placeholder="Search runbooks, tags..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                onSearch({ q: e.target.value || undefined, category: category || undefined });
              }}
            />
            <Search size={14} style={{ position: "absolute", left: 11, top: 11, color: "#64748b" }} />
          </div>
          {canEdit && (
            <button type="button" className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
              <Plus size={15} /> Add Runbook
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Pill Bar */}
      <div className="kb-filter-bar" role="tablist" aria-label="Runbook categories">
        {CATEGORIES.map((c) => {
          const active = category === c;
          const meta = c ? getCategoryMeta(c) : null;
          return (
            <button
              key={c || "all"}
              type="button"
              role="tab"
              aria-selected={active}
              className={`kb-pill ${active ? "active" : ""}`}
              onClick={() => selectCategory(c)}
            >
              {meta ? meta.label : "All Runbooks"}
            </button>
          );
        })}
      </div>

      {showForm && (
        <form className="form-grid" onSubmit={submitNew}>
          <input
            className="input"
            placeholder="slug-like-this"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            required
          />
          <select className="select" value={artCategory} onChange={(e) => setArtCategory(e.target.value)}>
            {CATEGORIES.filter(Boolean).map((c) => (
              <option key={c} value={c}>{getCategoryMeta(c).label}</option>
            ))}
          </select>
          <input
            className="input form-full"
            placeholder="Article title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <input
            className="input form-full"
            placeholder="Short summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            required
          />
          <textarea
            className="textarea form-full"
            rows={4}
            placeholder={"1. Check logs and health endpoint\n2. Restart affected worker\n3. Verify latency returns to normal"}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
          />
          <input
            className="input"
            placeholder="Comma-separated tags (e.g. docker,disk)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={() => setShowForm(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Runbook</button>
          </div>
        </form>
      )}

      {articles.length === 0 ? (
        <div className="kb-empty">
          <BookOpen size={24} />
          <p>No runbooks match your search or category filter.</p>
        </div>
      ) : (
        <div className="kb-grid-pro">
          {articles.map((a) => {
            const meta = getCategoryMeta(a.category);
            const Icon = meta.Icon;
            const steps = parseSteps(a.content);
            const allTags = parseTags(a.tags);
            const visibleTags = allTags.slice(0, 3);
            const extraCount = allTags.length - visibleTags.length;

            return (
              <article key={a.id} className="kb-card-pro" onClick={() => openArticle(a)}>
                <div className="kb-card-top">
                  <span className="kb-cat-chip" style={{ background: meta.bg, color: meta.color }}>
                    <Icon size={14} />
                    {meta.label}
                  </span>
                  <span className="kb-step-count">
                    {steps.length} step{steps.length === 1 ? "" : "s"}
                  </span>
                </div>

                <h3 className="kb-card-title">{a.title}</h3>
                <p className="kb-card-summary">{a.summary}</p>

                <div className="kb-card-footer">
                  <div className="kb-tags">
                    {visibleTags.map((tag) => (
                      <span key={tag} className="kb-tag">#{tag}</span>
                    ))}
                    {extraCount > 0 && <span className="kb-tag kb-tag-more">+{extraCount}</span>}
                  </div>
                  <span className="kb-open-link">
                    Read <ArrowRight size={13} />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeArticle && (
        <div className="drawer-backdrop" onClick={closeDrawer}>
          <aside
            className="drawer-panel kb-drawer-wide"
            role="dialog"
            aria-modal="true"
            aria-label={activeArticle.title}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header">
              <div style={{ minWidth: 0 }}>
                <div className="drawer-eyebrow">
                  {getCategoryMeta(activeArticle.category).label} • {activeArticle.slug}
                </div>
                <h3>{editing ? "Edit Runbook" : activeArticle.title}</h3>
              </div>
              <button type="button" className="icon-btn" onClick={closeDrawer} aria-label="Close runbook">
                <X size={18} />
              </button>
            </div>

            {editing && editDraft ? (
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
                  <span>Category</span>
                  <select
                    className="select"
                    value={editDraft.category}
                    onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value })}
                  >
                    {CATEGORIES.filter(Boolean).map((c) => (
                      <option key={c} value={c}>{getCategoryMeta(c).label}</option>
                    ))}
                  </select>
                </label>

                <label className="field-label">
                  <span>Summary</span>
                  <textarea
                    className="textarea"
                    rows={2}
                    value={editDraft.summary}
                    onChange={(e) => setEditDraft({ ...editDraft, summary: e.target.value })}
                    required
                  />
                </label>

                <label className="field-label">
                  <span>Troubleshooting Steps (one per line)</span>
                  <textarea
                    className="textarea"
                    rows={7}
                    value={editDraft.content}
                    onChange={(e) => setEditDraft({ ...editDraft, content: e.target.value })}
                    required
                  />
                </label>

                <label className="field-label">
                  <span>Tags (comma-separated)</span>
                  <input
                    className="input"
                    value={editDraft.tags}
                    onChange={(e) => setEditDraft({ ...editDraft, tags: e.target.value })}
                  />
                </label>

                <div className="drawer-footer">
                  <button type="button" className="btn" onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                    <Save size={14} /> {savingEdit ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="drawer-body">
                <p className="kb-reader-summary">{activeArticle.summary}</p>

                <div className="kb-action-row">
                  <button type="button" className="btn" onClick={() => handleCopy(activeArticle)}>
                    {copiedSteps ? <Check size={14} /> : <Copy size={14} />}
                    {copiedSteps ? "Copied" : "Copy Steps"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      const prompt = `Walk me through the "${activeArticle.title}" runbook and suggest checks we should run first.`;
                      closeDrawer();
                      onAskCopilot(prompt);
                    }}
                  >
                    <Bot size={14} /> Ask AI Copilot
                  </button>
                </div>

                <div>
                  <div className="kb-steps-heading">Troubleshooting Checklist</div>
                  <ol className="kb-steps-list">
                    {parseSteps(activeArticle.content).map((step, index) => (
                      <li key={index} className="kb-step-item">
                        <span className="kb-step-num">{index + 1}</span>
                        <span className="kb-step-text">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {parseTags(activeArticle.tags).length > 0 && (
                  <div className="kb-tags" style={{ marginTop: 6 }}>
                    {parseTags(activeArticle.tags).map((tag) => (
                      <span key={tag} className="kb-tag">#{tag}</span>
                    ))}
                  </div>
                )}

                {(canDelete || canEdit) && (
                  <div className="drawer-footer">
                    {canDelete ? (
                      <button
                        type="button"
                        className="btn btn-outline-danger"
                        onClick={() => {
                          const target = activeArticle;
                          closeDrawer();
                          onDelete(target);
                        }}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    ) : (
                      <span />
                    )}
                    {canEdit && (
                      <button type="button" className="btn" onClick={() => setEditing(true)}>
                        <Pencil size={14} /> Edit Runbook
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
