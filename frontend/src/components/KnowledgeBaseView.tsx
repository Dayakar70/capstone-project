import { useState } from "react";
import { Plus, Search } from "lucide-react";
import type { KBArticle } from "../types";

interface Props {
  articles: KBArticle[];
  onSearch: (params?: { q?: string; category?: string }) => void;
  onCreate: (payload: {
    slug: string;
    title: string;
    category: string;
    summary: string;
    content: string;
    tags: string;
  }) => Promise<boolean>;
}

const CATEGORIES = ["", "database", "network", "infrastructure", "security", "cloud", "access"];

export function KnowledgeBaseView({ articles, onSearch, onCreate }: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [artCategory, setArtCategory] = useState("infrastructure");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");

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

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Knowledge Base Runbooks</h2>
          <p className="panel-subtitle">Queried directly by the LangGraph <code>search_knowledge_base</code> tool</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <div style={{ position: "relative" }}>
            <input
              className="input"
              style={{ paddingLeft: 30 }}
              placeholder="Search runbooks..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                onSearch({ q: e.target.value || undefined, category: category || undefined });
              }}
            />
            <Search size={14} style={{ position: "absolute", left: 10, top: 10, color: "#64748b" }} />
          </div>
          <select
            className="select"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              onSearch({ q: query || undefined, category: e.target.value || undefined });
            }}
          >
            {CATEGORIES.map((c) => (
              <option key={c || "all"} value={c}>
                {c ? c : "All categories"}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
            <Plus size={15} /> Add Runbook
          </button>
        </div>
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
              <option key={c} value={c}>{c}</option>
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
            placeholder="Step-by-step troubleshooting instructions"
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

      <div className="kb-grid">
        {articles.map((a) => (
          <article key={a.id} className="kb-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span className="badge cat">{a.category}</span>
              <code style={{ fontSize: "0.7rem", color: "#64748b" }}>{a.slug}</code>
            </div>
            <h3>{a.title}</h3>
            <p style={{ margin: 0, fontSize: "0.82rem", color: "#475569" }}>{a.summary}</p>
            <div className="kb-content">{a.content}</div>
          </article>
        ))}
      </div>
    </div>
  );
}
