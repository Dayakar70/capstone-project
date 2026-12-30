def test_health_check(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["database"] == "ok"
    assert data["llm_provider"] == "demo"
    assert data["memory_backend"] == "memory"


def test_metrics_reflect_seed_data(client):
    resp = client.get("/api/metrics")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_tickets"] == 4
    assert data["kb_articles"] == 6
    assert data["critical_tickets"] == 1


def test_ticket_crud_lifecycle(client):
    # Create
    create_resp = client.post(
        "/api/tickets",
        json={
            "title": "Redis eviction spike on session cluster",
            "description": "Cache hit rate dropped below 75% after deploy.",
            "priority": "high",
            "category": "infrastructure",
            "assignee": "Member B",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    ticket_id = created["id"]
    assert created["status"] == "open"
    assert created["priority"] == "high"

    # List with filter
    list_resp = client.get("/api/tickets", params={"priority": "high", "search": "Redis"})
    assert list_resp.status_code == 200
    assert any(t["id"] == ticket_id for t in list_resp.json())

    # Update
    patch_resp = client.patch(
        f"/api/tickets/{ticket_id}",
        json={"status": "resolved", "assignee": "Member A"},
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["status"] == "resolved"
    assert updated["assignee"] == "Member A"

    # Delete
    del_resp = client.delete(f"/api/tickets/{ticket_id}")
    assert del_resp.status_code == 204

    # Verify 404 after delete
    get_resp = client.get(f"/api/tickets/{ticket_id}")
    assert get_resp.status_code == 404


def test_kb_search_and_create(client):
    resp = client.get("/api/kb", params={"q": "postgres pool"})
    assert resp.status_code == 200
    results = resp.json()
    assert len(results) >= 1
    assert "PostgreSQL" in results[0]["title"]

    create_resp = client.post(
        "/api/kb",
        json={
            "slug": "docker-disk-full-cleanup",
            "title": "Docker Host Disk Full Cleanup",
            "category": "infrastructure",
            "summary": "Free up disk space caused by unused Docker images and build caches.",
            "content": "Run docker system df followed by docker image prune -a --filter until=168h.",
            "tags": "docker,disk,storage,cleanup",
        },
    )
    assert create_resp.status_code == 201

    dup_resp = client.post(
        "/api/kb",
        json={
            "slug": "docker-disk-full-cleanup",
            "title": "Duplicate slug test",
            "category": "infrastructure",
            "summary": "Should return HTTP 409 conflict.",
            "content": "Duplicate slug check content for test.",
            "tags": "docker",
        },
    )
    assert dup_resp.status_code == 409


def test_ticket_validation_error(client):
    resp = client.post("/api/tickets", json={"title": "x", "priority": "urgent"})
    assert resp.status_code == 422


def test_missing_ticket_returns_404(client):
    assert client.get("/api/tickets/99999").status_code == 404
    assert client.patch("/api/tickets/99999", json={"status": "resolved"}).status_code == 404
    assert client.delete("/api/tickets/99999").status_code == 404


def test_thread_lifecycle_and_not_found(client):
    # Create thread
    create_resp = client.post("/api/threads")
    assert create_resp.status_code == 201
    thread_id = create_resp.json()["id"]

    # List threads includes newly created thread
    list_resp = client.get("/api/threads")
    assert list_resp.status_code == 200
    assert any(t["id"] == thread_id for t in list_resp.json())

    # Empty message history
    msg_resp = client.get(f"/api/threads/{thread_id}/messages")
    assert msg_resp.status_code == 200
    assert msg_resp.json() == []

    # Delete thread
    del_resp = client.delete(f"/api/threads/{thread_id}")
    assert del_resp.status_code == 204

    # Subsequent reads/deletes return 404
    assert client.get(f"/api/threads/{thread_id}/messages").status_code == 404
    assert client.delete(f"/api/threads/{thread_id}").status_code == 404


def test_database_url_normalization():
    from app.config import Settings

    s_short = Settings(database_url="postgres://user:pass@host:5432/db")
    assert s_short.is_postgres is True
    assert s_short.sqlalchemy_database_url == "postgresql+psycopg://user:pass@host:5432/db"
    assert s_short.psycopg_dsn == "postgresql://user:pass@host:5432/db"

    s_plain = Settings(database_url="postgresql://user:pass@host:5432/db")
    assert s_plain.is_postgres is True
    assert s_plain.sqlalchemy_database_url == "postgresql+psycopg://user:pass@host:5432/db"
    assert s_plain.psycopg_dsn == "postgresql://user:pass@host:5432/db"

    s_psycopg = Settings(database_url="postgresql+psycopg://user:pass@host:5432/db")
    assert s_psycopg.is_postgres is True
    assert s_psycopg.sqlalchemy_database_url == "postgresql+psycopg://user:pass@host:5432/db"
    assert s_psycopg.psycopg_dsn == "postgresql://user:pass@host:5432/db"

    s_sqlite = Settings(database_url="sqlite:///./opsdesk.db")
    assert s_sqlite.is_postgres is False
    assert s_sqlite.sqlalchemy_database_url == "sqlite:///./opsdesk.db"
