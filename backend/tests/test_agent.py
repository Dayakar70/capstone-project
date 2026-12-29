def test_agent_has_two_registered_tools(client):
    tool_names = {t.name for t in client.app.state.agent.tools}
    assert tool_names == {"search_knowledge_base", "manage_tickets"}


def test_agent_searches_kb_and_creates_ticket_in_single_turn(client):
    resp = client.post(
        "/api/chat",
        json={
            "message": "Search the runbook for Postgres pool timeout and create a critical ticket for that"
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    tools_called = [t["tool"] for t in data["tool_calls"]]
    assert "search_knowledge_base" in tools_called
    assert "manage_tickets" in tools_called
    assert "PostgreSQL" in data["reply"]

    # Ticket should actually be persisted in the database
    tickets = client.get("/api/tickets", params={"priority": "critical"}).json()
    assert len(tickets) == 2  # 1 seeded + 1 created by LangGraph tool


def test_agent_multi_turn_memory_and_thread_isolation(client):
    # Thread A: introduce name + create a ticket + follow up referencing "it"
    t1 = client.post("/api/chat", json={"message": "Hi, my name is Priya"}).json()
    thread_a = t1["thread_id"]
    assert "Priya" in t1["reply"]

    t2 = client.post(
        "/api/chat",
        json={
            "thread_id": thread_a,
            "message": 'Create a high priority ticket titled "API 502 spike in us-east-1"',
        },
    ).json()
    assert any(tc["tool"] == "manage_tickets" for tc in t2["tool_calls"])
    assert "API 502 spike in us-east-1" in t2["reply"]

    # Turn 3 relies on LangGraph memory for both the ticket ID and user name
    t3 = client.post(
        "/api/chat",
        json={"thread_id": thread_a, "message": "Mark it resolved please"},
    ).json()
    assert any(
        tc["tool"] == "manage_tickets" and tc["args"].get("action") == "update"
        for tc in t3["tool_calls"]
    )
    assert "resolved" in t3["reply"]

    t4 = client.post(
        "/api/chat",
        json={"thread_id": thread_a, "message": "What is my name?"},
    ).json()
    assert "Priya" in t4["reply"]

    # Thread B must NOT leak Thread A's memory
    tb = client.post("/api/chat", json={"message": "What is my name?"}).json()
    assert tb["thread_id"] != thread_a
    assert "Priya" not in tb["reply"]

    # Thread A persisted history can be reloaded
    history = client.get(f"/api/threads/{thread_a}/messages").json()
    assert len(history) == 8  # 4 user + 4 assistant messages
