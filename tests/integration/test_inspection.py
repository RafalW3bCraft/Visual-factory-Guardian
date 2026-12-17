import pytest
from fastapi.testclient import TestClient

from backend.api.hosted import app

payload = {
    "source": "file",
    "light": 23,
    "change": 51,
    "threshold": 18,
    "detail": 3,
    "samples": 16,
    "time": 2.5,
    "zone": "centre",
    "agent": "shift-a",
}
key = "example-for-tests-only-not-a-real-key"
headers = {"Authorization": "Bearer " + key}


@pytest.fixture
def client(monkeypatch):
    for name in ("MEKO_API_KEY", "MEKO_DATAPACK_ID", "NVIDIA_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("VFG_OPERATOR_TOKEN", key)
    with TestClient(app) as client:
        yield client


def test_disabled_provider_does_not_invent_recall(client):
    r = client.post("/api/v1/review", json=payload, headers=headers)
    assert r.status_code == 503
    assert key not in r.text
    assert client.get("/api/v1/providers").json() == {
        "meko": False,
        "nvidia": False,
        "operator": True,
    }


def test_protect_cloud_and_reject_extra_data(client, monkeypatch):
    assert client.post("/api/v1/review", json=payload).status_code == 401
    assert (
        client.post(
            "/api/v1/review", json={**payload, "camera_url": "private"}, headers=headers
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/review", json={**payload, "light": 101}, headers=headers
        ).status_code
        == 422
    )
    monkeypatch.delenv("VFG_OPERATOR_TOKEN")
    assert (
        client.post("/api/v1/review", json=payload, headers=headers).status_code == 503
    )


def test_learning_requires_review_and_recalls_on_second_shift(client, monkeypatch):
    from backend.api import inspection

    monkeypatch.setenv("MEKO_API_KEY", "stub")
    monkeypatch.setenv("MEKO_DATAPACK_ID", "isolated")
    calls = []

    async def context(case, signal):
        calls.append((case.agent, case.verdict, signal))
        return {
            "query": signal,
            "matches": ["VFG1 | low light | camera issue"] if len(calls) > 1 else [],
            "conversation": "test-only",
            "saved": bool(case.verdict),
        }

    monkeypatch.setattr(inspection, "context", context)
    r = client.post(
        "/api/v1/review", json={**payload, "verdict": "camera issue"}, headers=headers
    )
    assert r.status_code == 422 and not calls
    r = client.post(
        "/api/v1/review",
        json={**payload, "verdict": "camera issue", "approved": True},
        headers=headers,
    )
    assert r.json()["context"]["saved"]
    b = client.post(
        "/api/v1/review", json={**payload, "agent": "shift-b"}, headers=headers
    )
    assert b.json()["context"]["matches"] and b.json()["summary"] is None
    assert calls == [
        ("shift-a", "camera issue", "low light"),
        ("shift-b", None, "low light"),
    ]


def test_render_health_and_restricted_scenario(client):
    assert client.get("/api/v1/events?scenario_id=outside.json").status_code == 404
    assert (
        client.get("/api/v1/sensors?scenario_id=outside.json&line_id=x").status_code
        == 404
    )
    assert client.get("/api/v1/providers").headers["cache-control"] == "no-store"
