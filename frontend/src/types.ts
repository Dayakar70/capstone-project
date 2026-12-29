export type TicketStatus = "open" | "in_progress" | "resolved" | "closed";
export type TicketPriority = "low" | "medium" | "high" | "critical";

export interface Ticket {
  id: number;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  category: string;
  assignee: string;
  created_at: string;
  updated_at: string;
}

export interface KBArticle {
  id: number;
  slug: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  tags: string;
  created_at: string;
}

export interface ToolCallTrace {
  tool: string;
  args: Record<string, unknown>;
  output: string;
}

export interface ChatThread {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: number;
  thread_id: string;
  role: "user" | "assistant";
  content: string;
  tool_calls: ToolCallTrace[];
  created_at: string;
}

export interface ChatResponse {
  thread_id: string;
  thread_title: string;
  reply: string;
  tool_calls: ToolCallTrace[];
  provider: string;
  memory_backend: string;
}

export interface Metrics {
  total_tickets: number;
  open_tickets: number;
  in_progress_tickets: number;
  resolved_tickets: number;
  critical_tickets: number;
  kb_articles: number;
  chat_threads: number;
  llm_provider: string;
  memory_backend: string;
}
