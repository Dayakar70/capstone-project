import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const ADMIN_USER = {
  id: 1,
  name: "GOPI",
  email: "admin@smartsupport.ai",
  role: "admin",
  created_at: "2026-12-29T10:00:00Z",
};

const CUSTOMER_USER = {
  id: 4,
  name: "Ravi Kumar",
  email: "customer@acme.com",
  role: "customer",
  created_at: "2026-12-29T10:00:00Z",
};

const BASE_METRICS = {
  total_tickets: 4,
  open_tickets: 2,
  in_progress_tickets: 1,
  resolved_tickets: 1,
  critical_tickets: 1,
  kb_articles: 6,
  chat_threads: 0,
  llm_provider: "demo",
  memory_backend: "memory",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem("smartsupport_token", "test-token");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SmartSupport AI App", () => {
  it("shows login screen with quick demo roles when signed out", async () => {
    window.localStorage.clear();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Quick Demo Access")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Admin/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Customer/i })).toBeInTheDocument();
  });

  it("renders Customer Portal for customer role", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/auth/me")) return Promise.resolve(jsonResponse(CUSTOMER_USER));
        return Promise.resolve(jsonResponse([]));
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("SmartSupport Help Center")).toBeInTheDocument();
    });
    expect(screen.getByText(/How can we help you today, Ravi Kumar\?/i)).toBeInTheDocument();
  });

  it("renders dashboard metrics and copilot starters", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/auth/me")) return Promise.resolve(jsonResponse(ADMIN_USER));
        if (url.includes("/api/metrics")) return Promise.resolve(jsonResponse(BASE_METRICS));
        return Promise.resolve(jsonResponse([]));
      })
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("SmartSupport Assistant")).toBeInTheDocument();
      expect(screen.getByText("All Systems Live")).toBeInTheDocument();
    });
  });

  it("sends a chat message and expands tool-call details", async () => {
    const toolTrace = {
      tool: "search_knowledge_base",
      args: { query: "postgres pool" },
      output: JSON.stringify({ count: 1, results: [{ title: "PostgreSQL Runbook" }] }),
    };

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";

        if (url.includes("/api/auth/me")) return Promise.resolve(jsonResponse(ADMIN_USER));
        if (url.includes("/api/metrics")) return Promise.resolve(jsonResponse(BASE_METRICS));
        if (url.includes("/api/chat") && method === "POST") {
          return Promise.resolve(
            jsonResponse({
              thread_id: "thread-1",
              thread_title: "Postgres pool help",
              reply: "Found **PostgreSQL Runbook**.",
              tool_calls: [toolTrace],
              provider: "demo",
              memory_backend: "memory",
            })
          );
        }
        if (url.includes("/api/threads/thread-1/messages")) {
          return Promise.resolve(
            jsonResponse([
              {
                id: 1,
                thread_id: "thread-1",
                role: "user",
                content: "List all open tickets",
                tool_calls: [],
                created_at: "2026-12-29T10:00:00Z",
              },
              {
                id: 2,
                thread_id: "thread-1",
                role: "assistant",
                content: "Found **PostgreSQL Runbook**.",
                tool_calls: [toolTrace],
                created_at: "2026-12-29T10:00:01Z",
              },
            ])
          );
        }
        return Promise.resolve(jsonResponse([]));
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("List all open tickets")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("List all open tickets"));

    await waitFor(() => {
      expect(screen.getByText("Tool called: search_knowledge_base")).toBeInTheDocument();
    });

    expect(screen.queryByText("Arguments")).not.toBeInTheDocument();
    expect(screen.queryByText("Output")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Tool called: search_knowledge_base/i }));
    expect(screen.getByText("Arguments")).toBeInTheDocument();
    expect(screen.getByText("Output")).toBeInTheDocument();
  });

  it("opens analytics view and ticket detail drawer", async () => {
    const sampleTickets = [
      {
        id: 7,
        title: "API gateway 502 spike",
        description: "Intermittent 502 errors in prod",
        status: "open",
        priority: "critical",
        category: "cloud",
        assignee: "Priya Nair",
        created_at: "2026-12-29T10:00:00Z",
        updated_at: "2026-12-29T10:00:00Z",
      },
      {
        id: 8,
        title: "VPN reconnect guide",
        description: "User solved after cert refresh",
        status: "resolved",
        priority: "low",
        category: "network",
        assignee: "Rahul Menon",
        created_at: "2026-12-28T10:00:00Z",
        updated_at: "2026-12-29T08:00:00Z",
      },
    ];

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/auth/me")) return Promise.resolve(jsonResponse(ADMIN_USER));
        if (url.includes("/api/metrics")) return Promise.resolve(jsonResponse(BASE_METRICS));
        if (url.includes("/api/tickets")) return Promise.resolve(jsonResponse(sampleTickets));
        return Promise.resolve(jsonResponse([]));
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("All Systems Live")).toBeInTheDocument();
    });

    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    fireEvent.click(within(nav).getByRole("button", { name: /Analytics/i }));
    expect(screen.getByText("Analytics & Queue Insights")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /API gateway 502 spike/i }));
    await waitFor(() => {
      expect(screen.getByText("Edit Incident Details")).toBeInTheDocument();
    });
  });

  it("renders Team & SLA tab with targets and workload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/auth/me")) return Promise.resolve(jsonResponse(ADMIN_USER));
        if (url.includes("/api/metrics")) return Promise.resolve(jsonResponse(BASE_METRICS));
        if (url.includes("/api/tickets")) {
          return Promise.resolve(
            jsonResponse([
              {
                id: 9,
                title: "Auth service timeout",
                description: "Delayed login responses",
                status: "open",
                priority: "high",
                category: "access",
                assignee: "Priya Nair",
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
            ])
          );
        }
        return Promise.resolve(jsonResponse([]));
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("All Systems Live")).toBeInTheDocument();
    });

    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    fireEvent.click(within(nav).getByRole("button", { name: /Team & SLA/i }));
    expect(screen.getByText("Team & SLA Management")).toBeInTheDocument();
    expect(screen.getByText("Target: 1h")).toBeInTheDocument();
    expect(screen.getByText("Team Workload")).toBeInTheDocument();
    expect(screen.getAllByText("Priya Nair").length).toBeGreaterThanOrEqual(1);
  });

  it("shows error banner and keeps ticket form open when creation fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";

        if (url.includes("/api/auth/me")) return Promise.resolve(jsonResponse(ADMIN_USER));
        if (url.includes("/api/metrics")) return Promise.resolve(jsonResponse(BASE_METRICS));
        if (url.includes("/api/tickets") && method === "POST") {
          return Promise.resolve(new Response("Database unavailable", { status: 500 }));
        }
        return Promise.resolve(jsonResponse([]));
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("All Systems Live")).toBeInTheDocument();
    });
    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    fireEvent.click(within(nav).getByRole("button", { name: /Tickets/i }));
    fireEvent.click(screen.getByRole("button", { name: /New Ticket/i }));

    fireEvent.change(screen.getByPlaceholderText("Ticket title (min 3 characters)"), {
      target: { value: "Cache eviction alert" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create Ticket" }));

    await waitFor(() => {
      expect(screen.getByText("Database unavailable")).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText("Ticket title (min 3 characters)")).toBeInTheDocument();
  });
});
