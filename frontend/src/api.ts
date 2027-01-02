import type {
  AuthResponse,
  AuthUser,
  ChatMessage,
  ChatResponse,
  ChatThread,
  KBArticle,
  Metrics,
  TeamMember,
  Ticket,
  TicketComment,
  TicketPriority,
  TicketStatus,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
const TOKEN_KEY = "smartsupport_token";

export function getAuthToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage issues in restricted browsers
  }
}

export function getAuthHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text();
    let message = body || `Request failed (${res.status})`;
    try {
      const parsed = JSON.parse(body) as { detail?: string };
      if (parsed.detail) message = parsed.detail;
    } catch {
      // Keep raw text
    }
    throw new Error(message);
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

  exportTicketsExcelUrl: (params?: { status?: string; priority?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.priority) qs.set("priority", params.priority);
    if (params?.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return `${API_BASE}/api/tickets/export${suffix}`;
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

  listTicketComments: (ticketId: number) =>
    request<TicketComment[]>(`/api/tickets/${ticketId}/comments`),
  addTicketComment: (ticketId: number, payload: { body: string; is_internal?: boolean }) =>
    request<TicketComment>(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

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

  updateKB: (
    id: number,
    payload: Partial<{
      title: string;
      category: string;
      summary: string;
      content: string;
      tags: string;
    }>
  ) => request<KBArticle>(`/api/kb/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),

  deleteKB: (id: number) => request<void>(`/api/kb/${id}`, { method: "DELETE" }),

  listThreads: () => request<ChatThread[]>("/api/threads"),
  createThread: () => request<ChatThread>("/api/threads", { method: "POST" }),
  renameThread: (id: string, title: string) =>
    request<ChatThread>(`/api/threads/${id}`, { method: "PATCH", body: JSON.stringify({ title }) }),
  deleteThread: (id: string) => request<void>(`/api/threads/${id}`, { method: "DELETE" }),
  clearAllThreads: () => request<void>("/api/threads", { method: "DELETE" }),
  getThreadMessages: (id: string) => request<ChatMessage[]>(`/api/threads/${id}/messages`),

  sendChat: (payload: { thread_id?: string | null; message: string }) =>
    request<ChatResponse>("/api/chat", { method: "POST", body: JSON.stringify(payload) }),

  listTeam: () => request<TeamMember[]>("/api/team"),
  createTeamMember: (payload: { name: string; role: string; email: string }) =>
    request<TeamMember>("/api/team", { method: "POST", body: JSON.stringify(payload) }),
  deleteTeamMember: (id: number) => request<void>(`/api/team/${id}`, { method: "DELETE" }),

  login: (payload: { email: string; password: string }) =>
    request<AuthResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  register: (payload: { name: string; email: string; password: string }) =>
    request<AuthResponse>("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  getMe: () => request<AuthUser>("/api/auth/me"),
};
