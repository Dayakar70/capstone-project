# System Architecture — OpsDesk AI

## 1. High-Level Deployment & Runtime Architecture

```mermaid
flowchart LR
    User["User / Browser"] -->|"HTTP/HTTPS :80 / :5173"| Nginx["React SPA + Nginx Reverse Proxy"]
    Nginx -->|"/api/*"| API["FastAPI Backend (:8000)"]
    API -->|"SQLAlchemy ORM"| DB[("PostgreSQL 16 (:5432)")]
    API -->|"Invoke with thread_id"| LG["LangGraph Agent Runtime"]
    LG -->|"Read / Write Checkpoints"| DB
    LG -->|"Tool 1: search_knowledge_base"| KBTool["KB Search Service"]
    LG -->|"Tool 2: manage_tickets"| TicketTool["Ticket CRUD Service"]
    KBTool --> DB
    TicketTool --> DB
    LG -.->|"Optional LLM Call"| LLM["Gemini / OpenAI API"]
    LG -.->|"Zero-Key Fallback"| Demo["Deterministic Planner"]
```

## 2. LangGraph Stateful Agent Flow (2 Tools + Memory)

```mermaid
stateDiagram-v2
    [*] --> LoadCheckpoint: Receive message + thread_id
    LoadCheckpoint --> AgentNode: Hydrate message history
    AgentNode --> ToolNode: Tool call requested
    AgentNode --> SaveCheckpoint: Final answer ready
    ToolNode --> AgentNode: Return ToolMessage (search_knowledge_base / manage_tickets)
    SaveCheckpoint --> [*]: Persist thread state & return reply + tool_calls trace
```

### Tool Contracts
| Tool | Name | Parameters | Side Effects |
|---|---|---|---|
| **Tool 1** | `search_knowledge_base` | `query: str`, `category: Optional[str]` | Read-only search over `kb_articles` table |
| **Tool 2** | `manage_tickets` | `action: Literal["list","get","create","update"]`, `ticket_id?`, `title?`, `description?`, `priority?`, `status?`, `assignee?` | Reads or mutates `tickets` table |

### Memory Strategy
- Each conversation thread has a stable `thread_id` (UUID stored in `chat_threads`).
- When PostgreSQL is used and `langgraph-checkpoint-postgres` is available, LangGraph persists state with `PostgresSaver` so memory survives container restarts.
- In unit tests or SQLite local mode, `MemorySaver` provides identical graph checkpoint semantics.
- Additionally, user/assistant messages and tool call traces are saved in `chat_messages` so the React UI can reload thread history cleanly after page refreshes.

## 3. Database Schema (Entity-Relationship Diagram)

```mermaid
erDiagram
    TICKETS {
        int id PK
        string title
        text description
        string status "open | in_progress | resolved | closed"
        string priority "low | medium | high | critical"
        string category
        string assignee
        datetime created_at
        datetime updated_at
    }

    KB_ARTICLES {
        int id PK
        string slug UK
        string title
        string category
        text summary
        text content
        string tags
        datetime created_at
    }

    CHAT_THREADS {
        string id PK "UUID thread_id"
        string title
        datetime created_at
        datetime updated_at
    }

    CHAT_MESSAGES {
        int id PK
        string thread_id FK
        string role "user | assistant"
        text content
        text tool_calls_json
        datetime created_at
    }

    CHAT_THREADS ||--o{ CHAT_MESSAGES : contains
```

## 4. Request Sequence (Chat + Tool Execution + Memory)

```mermaid
sequenceDiagram
    participant UI as React Copilot UI
    participant API as FastAPI /api/chat
    participant DB as PostgreSQL
    participant LG as LangGraph Agent

    UI->>API: POST /api/chat { thread_id, message }
    API->>DB: Ensure chat_threads row & save user message
    API->>LG: invoke({ messages }, config={ thread_id })
    LG->>DB: Load checkpoint for thread_id
    LG->>LG: Reason (Gemini / OpenAI / Demo Planner)
    LG->>DB: Execute Tool 1 (search_knowledge_base) and/or Tool 2 (manage_tickets)
    LG->>DB: Persist updated checkpoint for thread_id
    LG-->>API: Final reply + tool_calls trace
    API->>DB: Save assistant message + tool_calls_json
    API-->>UI: 200 OK { thread_id, reply, tool_calls, provider }
    UI->>API: Refresh /api/tickets & /api/metrics if ticket mutated
```

## 5. AWS Target Architecture

```mermaid
flowchart TB
    Internet["Internet Users"] --> ALB["Application Load Balancer / Nginx (:80/:443)"]
    subgraph VPC["AWS VPC"]
        subgraph Public["Public Subnet"]
            ALB
            EC2["Option A: EC2 + Docker Compose (t3.small)"]
        end
        subgraph Private["Private Subnet"]
            ECS["Option B: ECS Fargate Services (Backend + Frontend)"]
            RDS[("Amazon RDS PostgreSQL 16")]
        end
    end
    GH["GitHub Actions CI/CD"] -->|"Push images / Deploy"| ECR["Amazon ECR"]
    ECR --> ECS
    EC2 -->|"Local volume or RDS"| RDS
    ECS --> RDS
```

## 6. Key Architectural Decisions
1. **Service-layer isolation**: FastAPI routers and LangGraph tools both call the same DB service layer, eliminating duplicated validation or business logic.
2. **Zero-key demo resilience**: The `LLM_PROVIDER=auto` setting uses Gemini or OpenAI when credentials are supplied and automatically falls back to a deterministic planner inside the *exact same LangGraph `StateGraph`*, ensuring tool execution and memory are always demonstrable.
3. **Health-gated container startup**: `docker-compose.yml` uses a `pg_isready` health check before starting FastAPI so migrations/seeding never race DB startup.
4. **Dual AWS deployment path**: Includes both a fast, low-cost **EC2 + Docker Compose** script (ideal for capstone demos) and a production-ready **Terraform (ECS Fargate + RDS)** template.
