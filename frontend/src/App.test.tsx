import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("OpsDesk AI App", () => {
  it("renders dashboard metrics and copilot starters", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/metrics")) return Promise.resolve(jsonResponse(BASE_METRICS));
        return Promise.resolve(jsonResponse([]));
      })
    );

    render(<App />);

    expect(screen.getByText("OpsDesk AI")).toBeInTheDocument();
    expect(screen.getByText("LangGraph AI Copilot")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("demo")).toBeInTheDocument();
      expect(screen.getByText("memory")).toBeInTheDocument();
    });
  });

  it("sends a chat message and expands the tool-call inspector", async () => {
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
    fireEvent.click(screen.getByText("List all open tickets"));

    await waitFor(() => {
      expect(screen.getByText("Tool called: search_knowledge_base")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Tool called: search_knowledge_base"));
    expect(screen.getByText("Arguments")).toBeInTheDocument();
    expect(screen.getByText("Output")).toBeInTheDocument();
  });

  it("shows error banner and keeps ticket form open when creation fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";

        if (url.includes("/api/metrics")) return Promise.resolve(jsonResponse(BASE_METRICS));
        if (url.includes("/api/tickets") && method === "POST") {
          return Promise.resolve(new Response("Database unavailable", { status: 500 }));
        }
        return Promise.resolve(jsonResponse([]));
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("demo")).toBeInTheDocument();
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
