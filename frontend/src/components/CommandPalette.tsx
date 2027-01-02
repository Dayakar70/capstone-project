import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  BookOpen,
  FileSpreadsheet,
  LogOut,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  Ticket as TicketIcon,
  Users,
} from "lucide-react";
import type { KBArticle, Ticket } from "../types";

export interface PaletteAction {
  id: string;
  group: "Actions" | "Navigation" | "Tickets" | "Runbooks";
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  keywords?: string;
  run: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  tickets: Ticket[];
  articles: KBArticle[];
  theme: "light" | "dark";
  isLeadOrAdmin: boolean;
  onNavigate: (tab: "copilot" | "tickets" | "kb" | "analytics" | "team") => void;
  onOpenTicket: (id: number) => void;
  onNewChat: () => void;
  onToggleTheme: () => void;
  onExportExcel: () => void;
  onLogout: () => void;
}

export function CommandPalette({
  open,
  onClose,
  tickets,
  articles,
  theme,
  isLeadOrAdmin,
  onNavigate,
  onOpenTicket,
  onNewChat,
  onToggleTheme,
  onExportExcel,
  onLogout,
}: Props) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<PaletteAction[]>(() => {
    const actions: PaletteAction[] = [
      {
        id: "act-new-chat",
        group: "Actions",
        title: "New AI Chat",
        subtitle: "Start a fresh Ask AI conversation",
        icon: <Plus size={15} />,
        keywords: "chat ask ai new thread",
        run: () => onNewChat(),
      },
      {
        id: "act-theme",
        group: "Actions",
        title: theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
        subtitle: "Change application color theme",
        icon: theme === "dark" ? <Sun size={15} /> : <Moon size={15} />,
        keywords: "theme dark light appearance mode",
        run: () => onToggleTheme(),
      },
    ];

    if (isLeadOrAdmin) {
      actions.push({
        id: "act-export",
        group: "Actions",
        title: "Export Tickets Report (Excel)",
        subtitle: "Download formatted .xlsx report",
        icon: <FileSpreadsheet size={15} />,
        keywords: "excel xlsx csv export download report",
        run: () => onExportExcel(),
      });
    }

    actions.push({
      id: "act-logout",
      group: "Actions",
      title: "Sign Out",
      subtitle: "Return to login screen",
      icon: <LogOut size={15} />,
      keywords: "logout signout exit account",
      run: () => onLogout(),
    });

    const nav: PaletteAction[] = [
      {
        id: "nav-copilot",
        group: "Navigation",
        title: "Ask AI",
        subtitle: "AI Support Assistant",
        icon: <Sparkles size={15} />,
        run: () => onNavigate("copilot"),
      },
      {
        id: "nav-tickets",
        group: "Navigation",
        title: "Tickets",
        subtitle: "Manage support queue",
        icon: <TicketIcon size={15} />,
        run: () => onNavigate("tickets"),
      },
      {
        id: "nav-kb",
        group: "Navigation",
        title: "Knowledge Base",
        subtitle: "Troubleshooting runbooks",
        icon: <BookOpen size={15} />,
        run: () => onNavigate("kb"),
      },
    ];

    if (isLeadOrAdmin) {
      nav.push(
        {
          id: "nav-analytics",
          group: "Navigation",
          title: "Analytics",
          subtitle: "Queue metrics & charts",
          icon: <BarChart3 size={15} />,
          run: () => onNavigate("analytics"),
        },
        {
          id: "nav-team",
          group: "Navigation",
          title: "Team & SLA",
          subtitle: "Assignees & breach watchlist",
          icon: <Users size={15} />,
          run: () => onNavigate("team"),
        }
      );
    }

    const ticketItems: PaletteAction[] = tickets.slice(0, 12).map((t) => ({
      id: `tkt-${t.id}`,
      group: "Tickets",
      title: `#${t.id} ${t.title}`,
      subtitle: `${t.status.replace("_", " ")} • ${t.priority} • ${t.assignee}`,
      icon: <TicketIcon size={15} />,
      keywords: `${t.id} ${t.category} ${t.priority} ${t.status} ${t.assignee}`,
      run: () => onOpenTicket(t.id),
    }));

    const kbItems: PaletteAction[] = articles.slice(0, 8).map((a) => ({
      id: `kb-${a.id}`,
      group: "Runbooks",
      title: a.title,
      subtitle: `${a.category} runbook`,
      icon: <BookOpen size={15} />,
      keywords: `${a.category} ${a.tags} ${a.summary}`,
      run: () => onNavigate("kb"),
    }));

    return [...actions, ...nav, ...ticketItems, ...kbItems];
  }, [tickets, articles, theme, isLeadOrAdmin, onNavigate, onOpenTicket, onNewChat, onToggleTheme, onExportExcel, onLogout]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter((item) => {
        const hay = `${item.title} ${item.subtitle ?? ""} ${item.keywords ?? ""} ${item.group}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 14);
  }, [items, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((idx) => (filtered.length ? (idx + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((idx) => (filtered.length ? (idx - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === "Enter" && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].run();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, selectedIndex, onClose]);

  if (!open) return null;

  let lastGroup = "";

  return (
    <div className="palette-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Quick Command Palette">
      <div className="palette-card" onClick={(e) => e.stopPropagation()}>
        <div className="palette-input-row">
          <Search size={16} className="palette-search-icon" />
          <input
            ref={inputRef}
            className="palette-input"
            placeholder="Search tickets, runbooks, or run a command..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <kbd className="palette-kbd">Esc</kbd>
        </div>

        <div className="palette-results">
          {filtered.length === 0 ? (
            <div className="palette-empty">No matches for &ldquo;{query}&rdquo;.</div>
          ) : (
            filtered.map((item, idx) => {
              const showGroup = item.group !== lastGroup;
              lastGroup = item.group;
              return (
                <div key={item.id}>
                  {showGroup && <div className="palette-group">{item.group}</div>}
                  <button
                    type="button"
                    className={`palette-item ${idx === selectedIndex ? "active" : ""}`}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => {
                      item.run();
                      onClose();
                    }}
                  >
                    <span className="palette-item-icon">{item.icon}</span>
                    <span className="palette-item-text">
                      <strong>{item.title}</strong>
                      {item.subtitle && <small>{item.subtitle}</small>}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="palette-footer">
          <span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span>
          <span><kbd>Enter</kbd> Open</span>
          <span><kbd>Esc</kbd> Close</span>
        </div>
      </div>
    </div>
  );
}
