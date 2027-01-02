from sqlalchemy.orm import Session

from app.models import KBArticle, TeamMember, Ticket, User
from app.security import hash_password

SEED_KB_ARTICLES = [
    {
        "slug": "postgres-connection-pool-exhaustion",
        "title": "PostgreSQL Connection Pool Exhaustion Runbook",
        "category": "database",
        "summary": "Diagnose and resolve SQLAlchemy / Postgres 'too many clients' or QueuePool timeout incidents.",
        "content": (
            "1. Check active connections with: SELECT count(*), state FROM pg_stat_activity GROUP BY state;\n"
            "2. Identify idle-in-transaction sessions lasting over 5 minutes and inspect owning services.\n"
            "3. Verify SQLAlchemy pool_size, max_overflow, and pool_pre_ping settings in production.\n"
            "4. Enable PgBouncer transaction pooling if concurrent replicas exceed max_connections.\n"
            "5. Terminate orphaned sessions only after confirming no batch migration is active."
        ),
        "tags": "postgres,postgresql,database,pool,timeout,connections,sqlalchemy",
    },
    {
        "slug": "vpn-gateway-handshake-timeout",
        "title": "VPN Gateway Handshake Timeout Troubleshooting",
        "category": "network",
        "summary": "Steps to recover corporate VPN login failures and TLS/IKE handshake timeouts.",
        "content": (
            "1. Confirm the user can reach the VPN gateway endpoint on UDP 500/4500 or TCP 443.\n"
            "2. Check if the client MFA token or device certificate has expired.\n"
            "3. Inspect VPN gateway CPU and active tunnel count for saturation.\n"
            "4. Clear stale client cache and reconnect using the secondary region profile.\n"
            "5. Escalate to NetOps if packet loss exceeds 2% on the peering link."
        ),
        "tags": "vpn,network,timeout,handshake,mfa,certificate,connectivity",
    },
    {
        "slug": "kubernetes-crashloopbackoff-guide",
        "title": "Kubernetes CrashLoopBackOff Investigation",
        "category": "infrastructure",
        "summary": "Rapid triage checklist for pods stuck in CrashLoopBackOff or OOMKilled states.",
        "content": (
            "1. Run kubectl describe pod <name> and check Last State (exit code 137 indicates OOMKilled).\n"
            "2. Inspect previous container logs: kubectl logs <name> --previous --tail=100.\n"
            "3. Validate ConfigMap/Secret keys and environment variable names.\n"
            "4. Check liveness/readiness probe delays if the app takes longer to warm up.\n"
            "5. Roll back the deployment immediately if the crash started after a release."
        ),
        "tags": "kubernetes,k8s,pod,crashloop,oom,docker,container,deploy",
    },
    {
        "slug": "ssl-tls-certificate-renewal",
        "title": "SSL/TLS Certificate Renewal & Expiry Remediation",
        "category": "security",
        "summary": "Resolve HTTPS certificate expiry warnings on Nginx, ALB, or ACM-managed endpoints.",
        "content": (
            "1. Inspect the active certificate chain using openssl s_client -connect host:443.\n"
            "2. Verify ACM or Let's Encrypt DNS validation CNAME records are intact.\n"
            "3. Re-issue or force renewal, then reload Nginx (nginx -s reload) without dropping connections.\n"
            "4. Confirm HSTS headers and TLS 1.2+ protocols remain enabled.\n"
            "5. Add a 30-day expiry alert in CloudWatch or Prometheus."
        ),
        "tags": "ssl,tls,https,certificate,nginx,acm,security,expired",
    },
    {
        "slug": "api-502-bad-gateway-aws-alb",
        "title": "AWS ALB 502 Bad Gateway & FastAPI Health Check Fix",
        "category": "cloud",
        "summary": "Fix 502 errors between AWS Application Load Balancer/Nginx and FastAPI containers.",
        "content": (
            "1. Check target group health status and ensure /api/health returns HTTP 200.\n"
            "2. Confirm uvicorn is bound to 0.0.0.0:8000 (not 127.0.0.1) inside the container.\n"
            "3. Align ALB idle timeout (60s) with Gunicorn/Uvicorn keep-alive timeout (65s).\n"
            "4. Inspect security group rules allowing inbound traffic from the ALB SG to port 8000.\n"
            "5. Review container memory limits and unhandled startup tracebacks."
        ),
        "tags": "aws,alb,502,gateway,fastapi,docker,healthcheck,nginx,deploy",
    },
    {
        "slug": "mfa-lockout-account-recovery",
        "title": "MFA Reset & Account Lockout Recovery",
        "category": "access",
        "summary": "Identity verification policy and steps to unlock accounts or reset MFA devices.",
        "content": (
            "1. Verify requester identity via manager approval or secondary out-of-band channel.\n"
            "2. Review recent failed sign-in logs for brute-force or impossible-travel signals.\n"
            "3. Temporarily revoke active sessions and issue a single-use MFA reset link.\n"
            "4. Confirm the user enrolls a hardware key or authenticator app within 24 hours.\n"
            "5. Record ticket ID and audit note in the identity console."
        ),
        "tags": "mfa,login,lockout,password,access,auth,sso,account",
    },
]

SEED_TICKETS = [
    {
        "title": "Production API seeing intermittent Postgres pool timeouts",
        "description": "Checkout service logged 14 QueuePool limit errors during peak traffic at 10:15 UTC.",
        "status": "open",
        "priority": "critical",
        "category": "database",
        "assignee": "Member A",
    },
    {
        "title": "Remote engineers experiencing VPN handshake timeout",
        "description": "Multiple users in APAC region report IKE timeout on the primary corporate VPN profile.",
        "status": "in_progress",
        "priority": "high",
        "category": "network",
        "assignee": "Member D",
    },
    {
        "title": "Staging TLS certificate expires in 5 days",
        "description": "Automated monitor flagged staging.opsdesk.internal for upcoming SSL renewal.",
        "status": "open",
        "priority": "medium",
        "category": "security",
        "assignee": "Member D",
    },
    {
        "title": "MFA reset requested for onboarding contractor",
        "description": "User replaced phone and needs TOTP re-enrollment after manager approval.",
        "status": "resolved",
        "priority": "low",
        "category": "access",
        "assignee": "Member C",
    },
]


SEED_TEAM_MEMBERS = [
    {"name": "Priya Nair", "role": "Support Lead", "email": "priya@smartsupport.ai"},
    {"name": "Rahul Menon", "role": "Senior SRE", "email": "rahul@smartsupport.ai"},
    {"name": "Ananya Rao", "role": "Security Engineer", "email": "ananya@smartsupport.ai"},
    {"name": "Vikram Singh", "role": "Platform Support", "email": "vikram@smartsupport.ai"},
]


SEED_USERS = [
    ("GOPI", "admin@smartsupport.ai", "Admin123!", "admin"),
    ("Priya Nair", "lead@smartsupport.ai", "Lead123!", "lead"),
    ("Rahul Menon", "agent@smartsupport.ai", "Agent123!", "agent"),
    ("Ravi Kumar", "customer@acme.com", "Customer123!", "customer"),
]


def seed_database(db: Session) -> None:
    """Idempotently populate initial KB articles, team members, demo users, and tickets."""
    existing_slugs = {row[0] for row in db.query(KBArticle.slug).all()}
    for item in SEED_KB_ARTICLES:
        if item["slug"] not in existing_slugs:
            db.add(KBArticle(**item))

    if db.query(TeamMember.id).count() == 0:
        for member in SEED_TEAM_MEMBERS:
            db.add(TeamMember(**member))

    existing_emails = {row[0].lower() for row in db.query(User.email).all()}
    for name, email, password, role in SEED_USERS:
        if email.lower() not in existing_emails:
            db.add(
                User(
                    name=name,
                    email=email.lower(),
                    password_hash=hash_password(password),
                    role=role,
                )
            )

    if db.query(Ticket.id).count() == 0:
        for idx, ticket in enumerate(SEED_TICKETS):
            data = dict(ticket)
            if idx in (0, 3):
                data["reporter_email"] = "customer@acme.com"
            db.add(Ticket(**data))
    else:
        # Ensure customer demo sees at least one existing sample ticket when upgrading
        has_customer_ticket = (
            db.query(Ticket.id).filter(Ticket.reporter_email == "customer@acme.com").first()
        )
        if not has_customer_ticket:
            first_ticket = db.query(Ticket).order_by(Ticket.id.asc()).first()
            if first_ticket and not first_ticket.reporter_email:
                first_ticket.reporter_email = "customer@acme.com"

    db.commit()
