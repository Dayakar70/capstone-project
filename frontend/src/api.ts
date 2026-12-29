import type {
  ChatMessage,
  ChatResponse,
  ChatThread,
  KBArticle,
  Metrics,
  Ticket,
  TicketPriority,
  TicketStatus,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || `Request failed (${res.status})`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const api = {
  getMetrics: () => request<Metrics>("/api/metrics"),

  listTickets: (params?: { status?: string; priority?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.priority) qs.set("priority", params.priority);
    if (params?.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<Ticket[]>(`/api/tickets${suffix}`);
  },

  createTicket: (payload: {
    title: string;
    description: string;
    priority: TicketPriority;
    category: string;
    assignee: string;
  }) => request<Ticket>("/api/tickets", { method: "POST", body: JSON.stringify(payload) }),

  updateTicket: (
    id: number,
    payload: Partial<{
      title: string;
      description: string;
      status: TicketStatus;
      priority: TicketPriority;
      category: string;
      assignee: string;
    }>
  ) => request<Ticket>(`/api/tickets/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),

  deleteTicket: (id: number) => request<void>(`/api/tickets/${id}`, { method: "DELETE" }),

  listKB: (params?: { q?: string; category?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.category) qs.set("category", params.category);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<KBArticle[]>(`/api/kb${suffix}`);
  },

  createKB: (payload: {
    slug: string;
    title: string;
    category: string;
    summary: string;
    content: string;
    tags: string;
  }) => request<KBArticle>("/api/kb", { method: "POST", body: JSON.stringify(payload) }),

  listThreads: () => request<ChatThread[]>("/api/threads"),
  createThread: () => request<ChatThread>("/api/threads", { method: "POST" }),
  deleteThread: (id: string) => request<void>(`/api/threads/${id}`, { method: "DELETE" }),
  getThreadMessages: (id: string) => request<ChatMessage[]>(`/api/threads/${id}/messages`),

  sendChat: (payload: { thread_id?: string | null; message: string }) =>
    request<ChatResponse>("/api/chat", { method: "POST", body: JSON.stringify(payload) }),
};
