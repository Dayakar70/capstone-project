export function BlueprintView() {
  const sections = [
    {
      title: "1. Plan and Architecture",
      items: [
        "Project scope & requirements — docs/SCOPE.md",
        "System, LangGraph, ER & AWS Mermaid diagrams — docs/ARCHITECTURE.md",
        "15-ticket sprint backlog & 4-member task allocation — docs/TICKETS_AND_ALLOCATION.md",
      ],
    },
    {
      title: "2. Build and Integrate",
      items: [
        "FastAPI REST API with OpenAPI / Swagger at /docs",
        "PostgreSQL 16 schema with SQLAlchemy ORM & idempotent seeding",
        "React + Vite + TypeScript dashboard synced with live backend APIs",
        "LangGraph StateGraph with 2 tools (search_knowledge_base, manage_tickets) & thread memory",
      ],
    },
    {
      title: "3. Deploy and Test",
      items: [
        "Docker Compose stack (db + backend + frontend Nginx proxy)",
        "GitHub Actions CI pipeline (.github/workflows/ci.yml) running pytest, Vitest, build & Docker check",
        "AWS deployment assets: EC2 quick-deploy script & Terraform ECS Fargate + RDS templates (infra/aws/)",
        "Automated backend & frontend test suites verifying CRUD, tools & thread memory",
      ],
    },
    {
      title: "4. Document and Demonstrate",
      items: [
        "Comprehensive README.md with setup, API, env vars & architecture diagram",
        "15-minute live demonstration runbook — docs/DEMO_SCRIPT.md",
        "Zero-key demo mode so the full LangGraph loop runs reliably during presentations",
        "Interactive Tool-Call Inspector proving real database & agent execution live",
      ],
    },
  ];

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Week 12 Team Capstone Coverage Matrix</h2>
          <p className="panel-subtitle">Every rubric topic is implemented and ready to demonstrate</p>
        </div>
      </div>
      <div className="blueprint-grid">
        {sections.map((section) => (
          <div key={section.title} className="blueprint-card">
            <h3>{section.title}</h3>
            <ul className="blueprint-list">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
