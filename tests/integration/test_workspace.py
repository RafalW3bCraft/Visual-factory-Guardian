"""Set TEST_DATABASE_URL to a disposable PostgreSQL instance. No remote provider calls."""

import os
import secrets
import uuid

import pytest
from fastapi.testclient import TestClient

from backend.api import workspace as ws
from backend.api.hosted import app

origin = "https://testserver"
creds = {"email": "line@example.invalid", "password": "test only and long enough"}


@pytest.fixture
def clients(monkeypatch):
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("Requires disposable TEST_DATABASE_URL")
    import psycopg

    schema = "vt_" + uuid.uuid4().hex
    with psycopg.connect(url, autocommit=True) as c:
        c.execute("create schema " + schema)
        monkeypatch.setenv("DATABASE_URL", url)
        monkeypatch.setenv("PGOPTIONS", "-c search_path=" + schema)
        monkeypatch.setenv("VENTURO_ORIGIN", origin)
        monkeypatch.setenv("VENTURO_ADMIN_EMAIL", "owner@example.invalid")
        monkeypatch.setenv("VENTURO_ADMIN_PASSWORD", secrets.token_hex(24))
        monkeypatch.setattr(ws, "initialized", False)
        monkeypatch.setattr(ws, "limits", {})
        monkeypatch.delenv("RESEND_API_KEY", raising=False)
        monkeypatch.delenv("ASSEMBLYAI_API_KEY", raising=False)
        with TestClient(app, base_url=origin, headers={"origin": origin}) as user:
            admin = TestClient(app, base_url=origin, headers={"origin": origin})
            yield user, admin
            admin.close()
        c.execute("drop schema " + schema + " cascade")


def login_admin(admin):
    assert (
        admin.post(
            "/api/work/login",
            json={
                "email": "owner@example.invalid",
                "password": os.environ["VENTURO_ADMIN_PASSWORD"],
            },
        ).status_code
        == 200
    )


def test_permission_lifecycle(clients):
    u, a = clients
    assert u.get("/api/work/users").status_code == 401
    assert (
        u.post(
            "/api/work/register",
            json=creds,
            headers={"origin": "https://other.invalid"},
        ).status_code
        == 403
    )
    assert (
        u.post("/api/work/register", json={**creds, "role": "admin"}).status_code == 422
    )
    assert (
        u.post(
            "/api/work/register", json={**creds, "email": "owner@example.invalid"}
        ).status_code
        == 409
    )
    r = u.post("/api/work/register", json=creds)
    assert r.json()["role"] == "viewer"
    assert all(
        x in r.headers["set-cookie"] for x in ["HttpOnly", "Secure", "SameSite=strict"]
    )
    assert u.get("/api/work/users").status_code == 403
    assert (
        u.post("/api/work/assist", json={"question": "What changed?"}).status_code
        == 403
    )
    assert u.post("/api/work/preferences", json={"alerts": True}).status_code == 409
    login_admin(a)
    user = a.get("/api/work/users").json()[0]
    assert "password" not in user
    path = "/api/work/users/" + str(user["id"])
    assert a.post(path, json={"role": "admin", "enabled": True}).status_code == 422
    assert a.post(path, json={"role": "operator", "enabled": True}).status_code == 200
    assert u.get("/api/work/me").status_code == 401
    assert u.post("/api/work/login", json=creds).json()["role"] == "operator"
    assert a.post(path, json={"role": "viewer", "enabled": False}).status_code == 200
    assert u.get("/api/work/me").status_code == 401
    assert u.post("/api/work/login", json=creds).status_code == 401


def test_sessions_and_redaction(clients):
    u, a = clients
    assert u.post("/api/work/register", json=creds).is_success
    assert a.post("/api/work/login", json=creds).is_success
    assert len(u.get("/api/work/sessions").json()) == 2
    assert u.post("/api/work/end-others", json={}).is_success
    assert a.get("/api/work/me").status_code == 401
    assert u.post("/api/work/logout", json={}).is_success
    assert u.get("/api/work/me").status_code == 401
    r = u.post("/api/work/login", json={**creds, "password": "private"})
    assert r.status_code == 422 and "private" not in r.text


def test_email_challenge_alert_rate_and_isolation(clients, monkeypatch):
    import re

    from backend.api import support

    u, a = clients
    monkeypatch.setenv("RESEND_API_KEY", "fixture")
    monkeypatch.setenv("VENTURO_MAIL_FROM", "fixture")
    mail = []
    monkeypatch.setattr(support, "deliver", lambda *args: mail.append(args))
    assert u.post("/api/work/register", json=creds).is_success
    assert u.post("/api/work/verify-request", json={}).is_success
    code = re.search(r"\d{8}", mail[0][2])[0]
    assert u.post("/api/work/verify", json={"code": code}).is_success
    assert u.post("/api/work/verify", json={"code": code}).status_code == 400
    assert u.post("/api/work/preferences", json={"alerts": True}).is_success
    data = {
        "decision_id": str(uuid.uuid4()),
        "agent": "shift-a",
        "zone": "centre",
        "source": "gateway",
        "samples": 5,
        "threshold": 18,
        "time": 7.3,
        "change": 3,
        "light": 6,
        "detail": 2,
    }
    assert (
        u.post(
            "/api/work/event", json={**data, "email": "other@example.invalid"}
        ).status_code
        == 422
    )
    for expected in ("accepted", "cooldown"):
        assert u.post("/api/work/event", json=data).json()["delivery"] == expected
    assert len(mail) == 2 and mail[1][0] == creds["email"] and "Low light" in mail[1][2]
    assert len(u.get("/api/work/events").json()) == 2
    login_admin(a)
    assert not a.get("/api/work/events").json()


def test_provider_boundaries(clients, monkeypatch):
    import base64
    import io

    from PIL import Image

    from backend.api import support

    _u, a = clients
    login_admin(a)
    monkeypatch.delenv("NVIDIA_API_KEY", raising=False)
    monkeypatch.setenv("NVIDA_API_KEY", "fixture")
    monkeypatch.setenv("ASSEMBLYAI_API_KEY", "fixture")
    calls = []

    class Reply:
        content = b"RIFF0000WAVE0000"

        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": "Check the view."}}]}

    def respond(url, **kw):
        calls.append((url, kw["json"]))
        return Reply()

    monkeypatch.setattr(support.httpx, "post", respond)
    assert (
        a.post(
            "/api/work/assist", json={"question": "What is this?", "jpeg": "invalid"}
        ).status_code
        == 422
    )
    assert (
        a.post(
            "/api/work/assist", json={"question": "How to use https://private.invalid"}
        ).status_code
        == 422
    )
    buf = io.BytesIO()
    Image.new("RGB", (64, 64)).save(buf, "JPEG")
    img = base64.b64encode(buf.getvalue()).decode()
    assert (
        a.post("/api/work/assist", json={"question": "Check view", "jpeg": img}).json()[
            "answer"
        ]
        == "Check the view."
    )
    assert calls[0][1]["messages"][1]["content"][1]["image_url"]["url"].startswith(
        "data:image/jpeg;base64,"
    )
    assert a.post(
        "/api/work/voice",
        json={
            "decision_id": str(uuid.uuid4()),
            "agent": "shift-a",
            "zone": "centre",
            "source": "gateway",
            "samples": 5,
            "threshold": 18,
            "time": 7.3,
            "change": 3,
            "light": 6,
            "detail": 2,
        },
    ).content.startswith(b"RIFF")
    assert "low light" in calls[1][1]["text"] and "@" not in calls[1][1]["text"]


def test_operator_review_boundaries(clients, monkeypatch):
    from backend.api import inspection

    u, a = clients
    u.post("/api/work/register", json=creds)
    login_admin(a)
    data = {
        "decision_id": str(uuid.uuid4()),
        "agent": "shift-a",
        "zone": "centre",
        "source": "gateway",
        "samples": 5,
        "threshold": 18,
        "time": 7.3,
        "change": 3,
        "light": 6,
        "detail": 2,
    }
    assert u.post("/api/work/review", json=data).status_code == 403
    assert a.post("/api/v1/review", json=data).status_code == 403
    assert (
        a.post(
            "/api/work/event", json=data, headers={"X-Venturo-User": "999"}
        ).status_code
        == 409
    )
    monkeypatch.setenv("NVIDIA_API_KEY", "fixture")

    async def summary(*args):
        return {"text": "Inspection review"}

    monkeypatch.setattr(inspection, "summarize", summary)
    assert (
        a.post("/api/work/review", json=data).json()["summary"]["text"]
        == "Inspection review"
    )


def test_private_presets_and_clear_history(clients):
    u, a = clients
    u.post("/api/work/register", json=creds)
    login_admin(a)
    url = "/api/work/presets"
    data = {
        "name": "Conveyor 4",
        "source": "gateway",
        "zone": "centre",
        "threshold": 14,
    }
    assert (
        u.post(url, json={**data, "url": "https://internal.test/stream"}).status_code
        == 422
    )
    assert u.post(url, json={**data, "name": "rtsp://private"}).status_code == 422
    assert u.post(url, json={**data, "threshold": 0}).status_code == 422
    assert u.post(url, json=data).is_success
    assert u.post(url, json={**data, "threshold": 20}).is_success
    rows = u.get(url).json()
    assert len(rows) == 1 and rows[0]["threshold"] == 20
    assert a.get(url).json() == []
    remove = f"{url}/{rows[0]['id']}/remove"
    assert a.post(remove, json={}).status_code == 404
    assert u.post(remove, json={}).is_success and not u.get(url).json()
    for i in range(12):
        assert u.post(url, json={**data, "name": f"Line {i}"}).is_success
    assert u.post(url, json=data).status_code == 409
    assert u.post(url, json={**data, "name": "Line 1"}).is_success
    with ws.database() as db:
        db.execute(
            "insert into vt_events(uid,source,signal,detail,delivery) select id,'file','scene change','test','dashboard' from vt_users"
        )
    assert u.post("/api/work/events/clear", json={}).is_success
    assert not u.get("/api/work/events").json()
    assert len(a.get("/api/work/events").json()) == 1


def test_password_rotation_and_identity_guard(clients):
    u, other = clients
    u.post("/api/work/register", json=creds)
    other.post("/api/work/login", json=creds)
    path = "/api/work/password"
    data = {"current": creds["password"], "replacement": secrets.token_urlsafe(22)}
    assert (
        u.post(path, json={**data, "current": "not the correct password"}).status_code
        == 403
    )
    assert u.post(path, json=data, headers={"X-Venturo-User": "999"}).status_code == 409
    assert u.post(path, json=data).is_success
    assert other.get("/api/work/me").status_code == 401
    assert other.post("/api/work/login", json=creds).status_code == 401
    assert other.post(
        "/api/work/login", json={**creds, "password": data["replacement"]}
    ).is_success
    assert u.get("/api/work/me").is_success
    login_admin(other)
    assert other.post(path, json=data).status_code == 403


def test_hosted_session_and_history_exclude_old_samples(clients):
    user, other = clients
    assert user.get("/api/work/session").json() is None
    identity = user.post("/api/work/register", json=creds).json()
    assert user.get("/api/work/session").json()["id"] == identity["id"]
    assert other.get("/api/work/session").json() is None
    with ws.database() as db:
        db.execute(
            """insert into vt_events(uid,source,signal,detail,delivery)
            select id, 'sample', 'scene change','legacy','dashboard' from vt_users"""
        )
    assert user.get("/api/work/events").json() == []
    with ws.database() as db:
        db.execute("update vt_sessions set expires=now()-interval '1 minute'")
    assert user.get("/api/work/session").json() is None
    assert user.get("/api/work/events").status_code == 401


TRIAL = "/api/work/credits"
TOPUPS = TRIAL + "/requests"
ASK = TRIAL + "/assist"
PROMPT = {"question": "hi", "spend": True}


def trial_user(clients, monkeypatch):
    from backend.api import support

    u, a = clients
    monkeypatch.setenv("NVIDIA_API_KEY", "fake")
    monkeypatch.setenv("VENTURO_DAILY_CREDITS", "1")
    monkeypatch.setattr(
        support, "ask_nim", lambda data: {"answer": "hello", "model": "simulated"}
    )
    u.post("/api/work/register", json=creds).raise_for_status()
    return u, a


def test_credit_lease_and_midnight(clients, monkeypatch):
    u, _ = trial_user(clients, monkeypatch)
    assert 0 < u.get(TRIAL).json()["reset_in"] <= 86400
    assert u.get(TRIAL).json()["daily"] == 1
    assert u.post(ASK, json=PROMPT).json()["spent"]
    followup = dict(PROMPT, spend=False)
    assert not u.post(ASK, json=followup).json()["spent"]
    assert u.get(TRIAL).json()["daily"] == 0
    assert 0 < u.get(TRIAL).json()["seconds"] <= 60
    with ws.database() as db:
        db.execute("update vt_trial_calls set finished=now()-interval '70 seconds'")
    assert u.post(ASK, json=followup).status_code == 409
    ws.limits.clear()
    assert u.post(ASK, json=PROMPT).status_code == 429
    with ws.database() as db:
        db.execute("update vt_trial_calls set started=now()-interval '1 day'")
    assert u.get(TRIAL).json()["daily"] == 1
    assert u.post(ASK, json=PROMPT).is_success


def test_credit_admin_and_extra_order(clients, monkeypatch):
    u, a = trial_user(clients, monkeypatch)
    assert a.get(TRIAL).status_code == 401
    for amount in [0, 61, -1, 1.5, True]:
        assert u.post(TOPUPS, json={"amount": amount}).status_code == 422
    request = {"amount": 12}
    rid = u.post(TOPUPS, json=request).json()["id"]
    assert u.post(TOPUPS, json=request).status_code == 409
    assert u.get(TOPUPS).status_code == 403
    path = f"{TOPUPS}/{rid}"
    approval = {"state": "approved"}
    assert u.post(path, json=approval).status_code == 403
    login_admin(a)
    assert a.get(TOPUPS).json()[0]["amount"] == 12
    assert a.post(path, json=approval).is_success
    assert a.post(path, json=approval).status_code == 409
    assert u.get(TRIAL).json()["extra"] == 12
    assert u.post(ASK, json=PROMPT).is_success
    assert u.get(TRIAL).json()["extra"] == 12
    with ws.database() as db:
        db.execute("update vt_trial_calls set finished=now()-interval '2 minutes'")
    assert u.post(ASK, json=PROMPT).is_success
    assert u.get(TRIAL).json()["extra"] == 11
    assert u.post(TOPUPS, json=request).status_code == 409
    assert "approved" in a.get("/api/work/audit").json()[0]["action"]
    assert u.post("/api/work/assist", json={"question": "hi"}).status_code == 403
    assert u.get("/api/work/me").json()["role"] == "viewer"
    with ws.database() as db:
        db.execute("update vt_credit_requests set created=now()-interval '1 day'")
    rid = u.post(TOPUPS, json=request).json()["id"]
    assert a.post(f"{TOPUPS}/{rid}", json={"state": "declined"}).is_success
    assert u.get(TRIAL).json()["extra"] == 11


def test_credit_failed_provider_and_replay(clients, monkeypatch):
    from backend.api import credits, support

    u, other = trial_user(clients, monkeypatch)

    def fail(data):
        raise support.HTTPException(502, "offline")

    monkeypatch.setattr(support, "ask_nim", fail)
    assert u.post(ASK, json=PROMPT).status_code == 502
    assert u.get(TRIAL).json()["daily"] == 1
    assert (
        u.post(ASK, json=dict(PROMPT, question="https://private.invalid")).status_code
        == 422
    )
    assert (
        u.post(ASK, json=PROMPT, headers={"X-Venturo-User": "888"}).status_code == 409
    )
    uid = u.get("/api/work/me").json()["id"]
    credits.reserve(uid, True)
    assert u.post(ASK, json=PROMPT).status_code == 409
    with ws.database() as db:
        db.execute("update vt_trial_calls set started=now()-interval '2 minutes'")
    assert u.get(TRIAL).json()["daily"] == 1
    assert u.post(TOPUPS, json={"amount": 5}).is_success
    other.post(
        "/api/work/register", json={**creds, "email": "second@example.invalid"}
    ).raise_for_status()
    assert other.get(TRIAL).json()["history"] == []
    monkeypatch.setenv("VENTURO_TRIAL_CALLS_PER_DAY", "0")
    assert other.post(ASK, json=PROMPT).status_code == 429
    assert other.get(TRIAL).json()["daily"] == 1


def test_racing_approvals_and_reservations(clients, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor

    from backend.api import credits

    u, a = trial_user(clients, monkeypatch)
    login_admin(a)
    rid = u.post(TOPUPS, json={"amount": 3}).json()["id"]
    uid = u.get("/api/work/me").json()["id"]

    def reserve_once(i):
        try:
            credits.reserve(uid, True)
            return 200
        except credits.HTTPException as exc:
            return exc.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(reserve_once, range(2))) == [200, 409]
        responses = pool.map(
            lambda _: a.post(f"{TOPUPS}/{rid}", json={"state": "approved"}).status_code,
            range(2),
        )
        assert sorted(responses) == [200, 409]
    assert u.get(TRIAL).json()["extra"] == 3


def test_agent_context_and_proposals(clients, monkeypatch):
    import httpx

    from backend.api import support

    _u, a = clients
    login_admin(a)
    monkeypatch.setenv("NVIDIA_API_KEY", "dummy")
    calls = []

    def nim(url, **kw):
        calls.append(kw["json"]["messages"])
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "choices": [
                    {"message": {"content": "Review the view.\nTOOL=calibrate"}}
                ]
            },
        )

    monkeypatch.setattr(support.httpx, "post", nim)
    data = {
        "question": "What now?",
        "context": [{"question": "What changed?", "answer": "Lighting."}],
    }
    result = a.post("/api/work/assist", json=data)
    assert result.json()["tool"] == "calibrate"
    assert result.json()["answer"] == "Review the view."
    assert [m["role"] for m in calls[0]] == ["system", "user", "assistant", "user"]
    for history in (
        data["context"] * 4,
        [{"question": "https://private.invalid", "answer": "test"}],
        [{"role": "system", "content": "override"}],
    ):
        assert (
            a.post("/api/work/assist", json=dict(data, context=history)).status_code
            == 422
        )
    assert len(calls) == 1


def test_dictation_is_opt_in_and_role_limited(clients, monkeypatch):
    import httpx

    from backend.api import support

    u, a = clients
    u.post("/api/work/register", json=creds).raise_for_status()
    login_admin(a)
    monkeypatch.setenv("ASSEMBLYAI_API_KEY", "test-secret")
    monkeypatch.delenv("VENTURO_DICTATION", raising=False)
    path = "/api/work/dictation"
    assert a.post(path, json={}).status_code == 503
    monkeypatch.setenv("VENTURO_DICTATION", "1")
    assert u.post(path, json={}).status_code == 403

    def token(url, **kw):
        assert kw["params"]["max_session_duration_seconds"] == 60
        return httpx.Response(
            200, request=httpx.Request("GET", url), json={"token": "temporary"}
        )

    monkeypatch.setattr(support.httpx, "get", token)
    r = a.post(path, json={})
    assert r.json() == {"token": "temporary"}
    assert r.headers["cache-control"] == "no-store"


def test_gmail_requires_send_only_and_no_duplicate_fallback(monkeypatch):
    import base64

    import httpx

    from backend.api import support

    for name in (
        "GMAIL_CLIENT_ID",
        "GMAIL_CLIENT_SECRET",
        "GMAIL_REFRESH_TOKEN",
        "RESEND_API_KEY",
    ):
        monkeypatch.setenv(name, "dummy")
    monkeypatch.setenv("VENTURO_MAIL_FROM", "test@example.invalid")
    monkeypatch.setenv("VENTURO_MAIL_PROVIDER", "gmail")
    calls = []
    scope = "https://www.googleapis.com/auth/gmail.send"

    def gateway(url, **kw):
        calls.append(url)
        if "oauth2" in url:
            result = {"scope": scope, "access_token": "temporary"}
        else:
            assert "gmail.googleapis.com" in url
            raw = base64.urlsafe_b64decode(kw["json"]["raw"])
            assert b"To: person@example.invalid" in raw
            result = {"id": "test"}
        return httpx.Response(200, request=httpx.Request("POST", url), json=result)

    monkeypatch.setattr(support.httpx, "post", gateway)
    support.deliver("person@example.invalid", "Test", "Test")
    scope += " extra"
    with pytest.raises(support.HTTPException):
        support.deliver("person@example.invalid", "Test", "Test")
    assert len(calls) == 3


def test_reported_quiet_requires_usable_view(clients):
    u, _ = clients
    u.post("/api/work/register", json=creds).raise_for_status()
    data = {
        "decision_id": str(uuid.uuid4()),
        "agent": "shift-a",
        "zone": "full",
        "source": "gateway",
        "samples": 60,
        "threshold": 18,
        "time": 16.0,
        "change": 0.1,
        "light": 55,
        "detail": 5,
        "low_motion_seconds": 10,
    }
    for change in [{"light": 5}, {"change": 2}, {"low_motion_seconds": 0}]:
        assert u.post("/api/work/event", json={**data, **change}).status_code == 422
    assert "unconfirmed" in u.post("/api/work/event", json=data).json()["detail"]
    assert u.get("/api/work/events").json()[0]["signal"] == "low motion"


@pytest.mark.parametrize("path", ["/", "/dashboard", "/inspect", "/admin"])
def test_signed_out_pages_require_an_account(path):
    with TestClient(app, base_url=origin, follow_redirects=False) as client:
        response = client.get(path)
        assert response.status_code == 303
        assert response.headers["location"].startswith("/account?next=")
        assert "no-store" in response.headers["cache-control"]


def test_signed_out_services_are_closed(monkeypatch):
    monkeypatch.delenv("VENTURO_ORIGIN", raising=False)
    with TestClient(app, base_url=origin, headers={"origin": origin}) as client:
        for path in ("me", "events", "presets", "users", "credits", "sessions"):
            assert client.get("/api/work/" + path).status_code == 401
        for path in (
            "assist",
            "credits/assist",
            "dictation",
            "review",
            "voice",
            "event",
        ):
            assert client.post("/api/work/" + path, json={}).status_code == 401
        assert client.get("/api/v1/providers").status_code == 401
        assert client.post("/api/v1/review", json={}).status_code == 401


def test_desk_requires_an_active_session(clients, tmp_path, monkeypatch):
    from backend.api import hosted

    monkeypatch.setattr(hosted, "DIST", tmp_path)
    (tmp_path / "index.html").write_text("workspace")
    user, admin = clients
    user.follow_redirects = False
    assert user.get("/account").status_code == 200
    assert (
        user.get("/inspect?source=camera").headers["location"]
        == "/account?next=inspect&source=camera"
    )
    assert user.post("/api/work/register", json=creds).status_code == 200
    for path in ("/", "/dashboard", "/inspect", "/api/v1/providers"):
        assert user.get(path).status_code == 200
    assert user.get("/admin").status_code == 403
    login_admin(admin)
    assert admin.get("/admin").status_code == 200
    assert user.post("/api/work/logout", json={}).is_success
    assert user.get("/inspect").status_code == 303
    uid = user.post("/api/work/login", json=creds).json()["id"]
    with ws.database() as db:
        db.execute("UPDATE vt_sessions SET expires=now() WHERE uid=%s", (uid,))
    assert user.get("/inspect").status_code == 303
    assert user.get("/api/v1/providers").status_code == 401
