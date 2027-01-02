def _login(client, email: str, password: str) -> dict:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_auth_me_requires_token(client):
    assert client.get("/api/auth/me").status_code == 401


def test_seeded_roles_and_customer_registration(client):
    admin = _login(client, "admin@smartsupport.ai", "Admin123!")
    assert admin["user"]["role"] == "admin"
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {admin['access_token']}"})
    assert me.status_code == 200
    assert me.json()["email"] == "admin@smartsupport.ai"

    # Bad password fails
    bad = client.post("/api/auth/login", json={"email": "admin@smartsupport.ai", "password": "wrong"})
    assert bad.status_code == 401

    # Self-signup always assigns customer role
    reg = client.post(
        "/api/auth/register",
        json={"name": "Sita Devi", "email": "sita@example.com", "password": "Password123!"},
    )
    assert reg.status_code == 201
    assert reg.json()["user"]["role"] == "customer"

    # Duplicate email returns 409
    dup = client.post(
        "/api/auth/register",
        json={"name": "Sita Again", "email": "sita@example.com", "password": "Password123!"},
    )
    assert dup.status_code == 409


def test_rbac_enforcement_and_customer_isolation(client):
    admin_tok = _login(client, "admin@smartsupport.ai", "Admin123!")["access_token"]
    lead_tok = _login(client, "lead@smartsupport.ai", "Lead123!")["access_token"]
    agent_tok = _login(client, "agent@smartsupport.ai", "Agent123!")["access_token"]
    cust_tok = _login(client, "customer@acme.com", "Customer123!")["access_token"]

    admin_h = {"Authorization": f"Bearer {admin_tok}"}
    lead_h = {"Authorization": f"Bearer {lead_tok}"}
    agent_h = {"Authorization": f"Bearer {agent_tok}"}
    cust_h = {"Authorization": f"Bearer {cust_tok}"}

    # Customer creates ticket -> forced open, unassigned, reporter_email set
    c_resp = client.post(
        "/api/tickets",
        headers=cust_h,
        json={
            "title": "Billing invoice PDF missing",
            "description": "Cannot download last month invoice.",
            "priority": "medium",
            "category": "general",
            "assignee": "Admin",
            "status": "resolved",
        },
    )
    assert c_resp.status_code == 201
    c_ticket = c_resp.json()
    assert c_ticket["status"] == "open"
    assert c_ticket["assignee"] == "Unassigned"
    assert c_ticket["reporter_email"] == "customer@acme.com"

    # Customer only sees own tickets and cannot access internal APIs
    cust_list = client.get("/api/tickets", headers=cust_h).json()
    assert all(t["reporter_email"] == "customer@acme.com" for t in cust_list)
    assert client.patch(f"/api/tickets/{c_ticket['id']}", headers=cust_h, json={"status": "resolved"}).status_code == 403
    assert client.delete(f"/api/tickets/{c_ticket['id']}", headers=cust_h).status_code == 403
    assert client.get("/api/tickets/export", headers=cust_h).status_code == 403
    assert client.get("/api/team", headers=cust_h).status_code == 403
    assert client.get("/api/threads", headers=cust_h).status_code == 403

    # Agent can update tickets but cannot delete or export
    assert client.patch(f"/api/tickets/{c_ticket['id']}", headers=agent_h, json={"status": "in_progress"}).status_code == 200
    assert client.delete(f"/api/tickets/{c_ticket['id']}", headers=agent_h).status_code == 403
    assert client.get("/api/tickets/export", headers=agent_h).status_code == 403

    # Lead can export Excel but cannot delete tickets
    assert client.get("/api/tickets/export", headers=lead_h).status_code == 200
    assert client.delete(f"/api/tickets/{c_ticket['id']}", headers=lead_h).status_code == 403

    # Admin can delete
    assert client.delete(f"/api/tickets/{c_ticket['id']}", headers=admin_h).status_code == 204


def test_ticket_comments_public_vs_internal(client):
    admin_tok = _login(client, "admin@smartsupport.ai", "Admin123!")["access_token"]
    cust_tok = _login(client, "customer@acme.com", "Customer123!")["access_token"]
    admin_h = {"Authorization": f"Bearer {admin_tok}"}
    cust_h = {"Authorization": f"Bearer {cust_tok}"}

    created = client.post(
        "/api/tickets",
        headers=cust_h,
        json={
            "title": "Cannot export report PDF",
            "description": "Export button spins indefinitely.",
            "priority": "high",
            "category": "general",
        },
    )
    assert created.status_code == 201
    tid = created.json()["id"]

    # Staff posts one public reply and one private internal note
    assert (
        client.post(
            f"/api/tickets/{tid}/comments",
            headers=admin_h,
            json={"body": "We are investigating this now.", "is_internal": False},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/tickets/{tid}/comments",
            headers=admin_h,
            json={"body": "Secret internal DB note", "is_internal": True},
        ).status_code
        == 201
    )

    # Customer posts reply attempting is_internal=True -> forced False
    cust_reply = client.post(
        f"/api/tickets/{tid}/comments",
        headers=cust_h,
        json={"body": "Thanks, please keep me posted!", "is_internal": True},
    )
    assert cust_reply.status_code == 201
    assert cust_reply.json()["is_internal"] is False

    # Staff sees all 3 comments; customer only sees the 2 public comments
    staff_comments = client.get(f"/api/tickets/{tid}/comments", headers=admin_h).json()
    cust_comments = client.get(f"/api/tickets/{tid}/comments", headers=cust_h).json()
    assert len(staff_comments) == 3
    assert len(cust_comments) == 2
    assert all(not c["is_internal"] for c in cust_comments)
