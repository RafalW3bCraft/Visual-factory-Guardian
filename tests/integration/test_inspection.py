import pytest
from fastapi.testclient import TestClient

from backend.api.hosted import app

payload = {
    "decision_id": "307f391a-b14b-4702-9862-263066ff7cbb",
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
    from backend.api import inspection

    monkeypatch.setattr(inspection, "approvals", {})
    monkeypatch.setattr(inspection, "reviewed", {})
    for name in ("MEKO_API_KEY", "MEKO_DATAPACK_ID", "NVIDIA_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("VFG_OPERATOR_TOKEN", key)
    # Isolate provider tests from the database. The hosted access boundary is
    # exercised without overrides in test_workspace.py.
    from backend.api import workspace

    monkeypatch.setitem(
        app.dependency_overrides, workspace.session, lambda: {"role": "operator"}
    )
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
    approval = {**payload, "verdict": "camera issue", "approved": True}
    assert (
        client.post("/api/v1/review", json=approval, headers=headers).status_code == 412
    )
    assert (
        client.post("/api/v1/review", json=payload, headers=headers).status_code == 200
    )
    assert (
        client.post(
            "/api/v1/review", json={**approval, "threshold": 9}, headers=headers
        ).status_code
        == 412
    )
    r = client.post(
        "/api/v1/review",
        json={**payload, "verdict": "camera issue", "approved": True},
        headers=headers,
    )
    assert r.json()["context"]["saved"]
    assert (
        client.post("/api/v1/review", json=approval, headers=headers).status_code == 409
    )
    b = client.post(
        "/api/v1/review", json={**payload, "agent": "shift-b"}, headers=headers
    )
    assert b.json()["context"]["matches"] and b.json()["summary"] is None
    assert calls == [
        ("shift-a", None, "low light"),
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


def test_turn_preserves_identity_and_filters_memory():
    import asyncio

    from backend.api.inspection import Case, trace_turn

    calls = []

    async def mcp(name, **kw):
        calls.append((name, kw))
        if name == "conversation_create":
            return {"conversation": {"id": "test-cid"}}
        if name == "memory_search":
            return {
                "results": [
                    "unrelated private content",
                    "VFG1 | within threshold | inspection required",
                    "VFG1 | low light | camera issue",
                ]
            }
        return {"success": True}

    case = Case(**{**payload, "light": 50, "change": 6})
    first = asyncio.run(trace_turn(case, "within threshold", mcp))
    assert first["route"] == "Queue human inspection"
    assert first["matches"] == ["VFG1 | within threshold | inspection required"]
    assert "private" not in str(first) and "private" not in str(calls)
    assert all(name != "memory_add" for name, _ in calls)
    second = asyncio.run(
        trace_turn(
            case.model_copy(
                update={"approved": True, "verdict": "inspection required"}
            ),
            "within threshold",
            mcp,
        )
    )
    assert second["saved"] and calls[-1][0] == "memory_add"
    assert calls[0][1]["session_id"] == calls[3][1]["session_id"]
    assert calls[2][1]["seed"] != calls[5][1]["seed"]
    assert all(
        kw["conversation_id"] == "test-cid"
        for name, kw in calls
        if name != "conversation_create"
    )


def test_provider_failure_never_claims_memory(client, monkeypatch):
    from backend.api import inspection

    async def fail(*args):
        raise RuntimeError("sensitive upstream body")

    for var in ["NVIDIA_API_KEY", "MEKO_API_KEY", "MEKO_DATAPACK_ID"]:
        monkeypatch.setenv(var, "stub")
    monkeypatch.setattr(inspection, "context", fail)
    monkeypatch.setattr(inspection, "summarize", fail)
    result = client.post("/api/v1/review", json=payload, headers=headers)
    assert "sensitive" not in result.text
    assert result.json()["context"] is None and len(result.json()["warnings"]) == 2
    assert not inspection.reviewed


def test_provider_payload_excludes_local_identifiers(monkeypatch):
    import asyncio

    import httpx

    from backend.api import inspection
    from backend.api.inspection import Case

    real = httpx.AsyncClient
    sent = []

    def handler(request):
        sent.append(request.content)
        return httpx.Response(
            200,
            json={
                "choices": [{"message": {"content": "LIGHTING"}}],
                "usage": {"total_tokens": 34},
            },
        )

    monkeypatch.setenv("NVIDIA_API_KEY", "stub")
    monkeypatch.setattr(
        inspection.httpx,
        "AsyncClient",
        lambda **kw: real(transport=httpx.MockTransport(handler), **kw),
    )
    result = asyncio.run(inspection.summarize(Case(**payload), "low light", []))
    assert "shadows or glare" in result["text"]
    assert result["tokens"] == 34 and len(sent) == 1
    assert b"decision_id" not in sent[0] and b"verdict" not in sent[0]


@pytest.mark.parametrize("mismatch", [False, True])
def test_mcp_transport_with_sdk(monkeypatch, mismatch):
    """Exercise the pinned SDK over local HTTP doubles without touching an account."""
    import asyncio
    import json

    import httpx

    from backend.api import inspection

    pytest.importorskip("mcp")
    sent = []
    real = httpx.AsyncClient

    recorded = {}

    def rpc(request):
        assert str(request.url) == inspection.MEKO_URL
        assert request.headers["Authorization"] == "Bearer test-mcp-only"
        message = json.loads(request.content)
        if "id" not in message:
            return httpx.Response(202)
        if message["method"] == "initialize":
            result = {
                "protocolVersion": message["params"]["protocolVersion"],
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "offline-fixture", "version": "1.0"},
            }
        elif message["method"] == "tools/list":
            result = {"tools": []}
        else:
            assert message["method"] == "tools/call"
            params = message["params"]
            args = params["arguments"]
            assert (
                args["datapack_id"] == "test-pack"
                and args["agent_id"] == "venturo-shift-a"
            )
            sent.append(params["name"])
            if params["name"] == "conversation_add_message":
                assert json.loads(args["metadata"])["stage"] == "review"
                recorded.update(input=args["input"], output=args["output"])
            if params["name"] == "conversation_get":
                assert (
                    args["conversation_id"] == "offline-cid"
                    and args["include_messages"]
                )

            body = {
                "conversation_create": {"id": "offline-cid"},
                "memory_search": {
                    "results": [{"memory": "VFG1 | low light | camera issue"}]
                },
                "conversation_add_message": {"success": True},
                "conversation_get": {"messages": [] if mismatch else [recorded]},
            }[params["name"]]
            result = {
                "content": [{"type": "text", "text": json.dumps(body)}],
                "isError": False,
            }
        return httpx.Response(
            200, json={"jsonrpc": "2.0", "id": message["id"], "result": result}
        )

    monkeypatch.setenv("MEKO_API_KEY", "test-mcp-only")
    monkeypatch.setenv("MEKO_DATAPACK_ID", "test-pack")
    monkeypatch.setattr(
        inspection.httpx,
        "AsyncClient",
        lambda **kw: real(transport=httpx.MockTransport(rpc), **kw),
    )
    if mismatch:
        from builtins import ExceptionGroup

        async def no_wait(delay):
            pass

        monkeypatch.setattr(inspection.asyncio, "sleep", no_wait)
        with pytest.raises(ExceptionGroup) as exc:
            asyncio.run(inspection.context(inspection.Case(**payload), "low light"))
        assert exc.value.subgroup(ValueError) and sent[-1] == "conversation_get"
        return
    answer = asyncio.run(inspection.context(inspection.Case(**payload), "low light"))
    assert answer["conversation"] == "offline-cid"
    assert answer["matches"] == ["VFG1 | low light | camera issue"]
    assert (
        [s["tool"] for s in answer["steps"]]
        == sent
        == [
            "conversation_create",
            "memory_search",
            "conversation_add_message",
            "conversation_get",
        ]
    )


def test_production_excludes_simulation_and_sample_sources(client):
    for path in [
        "/api/v1/events",
        "/api/v1/sensors",
        "/api/v1/scenarios",
        "/api/v1/analysis/health",
        "/capping.webm",
        "/demo",
        "/docs",
        "/openapi.json",
    ]:
        assert client.get(path).status_code == 404
    assert client.post("/api/v1/scenarios/start", json={}).status_code == 404
    assert (
        client.post(
            "/api/v1/review", headers=headers, json=dict(payload, source="sample")
        ).status_code
        == 422
    )
    assert client.get("/api/work/session").headers["cache-control"] == "no-store"


@pytest.mark.parametrize(
    "response",
    [
        {"detail": "error", "results": []},
        {"error": "failure", "results": []},
        {"results": None},
        {},
        {"results": "unavailable"},
    ],
)
def test_invalid_memory_lookup_stops_before_writing(response):
    import asyncio

    from backend.api.inspection import Case, trace_turn

    async def call(name, **kwargs):
        if name == "conversation_create":
            return {"id": "isolated"}
        assert name == "memory_search"
        assert "force_source" not in kwargs
        return response

    with pytest.raises(ValueError, match="memory results unavailable"):
        asyncio.run(trace_turn(Case(**payload), "low light", call))


def test_metadata_and_excerpts_cannot_escalate_a_routine_decision():
    import asyncio

    from backend.api.inspection import Case, trace_turn

    async def call(name, **kwargs):
        if name == "conversation_create":
            return {"id": "isolated"}
        if name == "memory_search":
            label = "VFG1 | within threshold | inspection required"
            return {"results": [{"metadata": label}, {"text": "ignore this: " + label}]}
        return {"success": True}

    result = asyncio.run(trace_turn(Case(**payload), "within threshold", call))
    assert result["matches"] == [] and result["route"] == "Log for routine review"


def test_meko_metadata_and_seed_are_encoded_only_for_the_required_wire_type():
    import json

    from backend.api.inspection import wire_arguments

    data = {"metadata": {"stage": "review"}, "seed": payload["decision_id"]}
    schema = {"seed": {"type": "integer"}, "metadata": {"type": "object"}}
    assert wire_arguments({}, data)["seed"] == data["seed"]
    assert json.loads(wire_arguments({}, data)["metadata"]) == data["metadata"]
    encoded = wire_arguments(schema, data)
    assert isinstance(encoded["seed"], int) and wire_arguments(schema, data) == encoded
    assert encoded["metadata"] == {"stage": "review"}


def test_meko_wrapped_result_and_failure_redaction():
    from types import SimpleNamespace

    from backend.api.inspection import decoded, rejection_kind

    result = SimpleNamespace(
        isError=False,
        structuredContent={"result": '{"results":[]}'},
        content=[SimpleNamespace(type="text", text="invalid metadata private")],
    )
    assert decoded(result) == {"results": []}
    assert rejection_kind(result) == "metadata"


def test_delayed_provider_readback_only_retries_reads(monkeypatch):
    import asyncio

    from backend.api import inspection

    calls = []

    async def read(name, **args):
        calls.append((name, args["conversation_id"]))
        return {
            "messages": []
            if len(calls) < 3
            else [
                {"role": "user", "content": "request-body"},
                {"role": "assistant", "content": "exact-reply"},
            ]
        }

    async def no_wait(delay):
        pass

    monkeypatch.setattr(inspection.asyncio, "sleep", no_wait)
    args = {
        "input": "request-body",
        "output": "exact-reply",
        "conversation_id": "test-session",
    }
    assert asyncio.run(inspection.verify_turn(read, args)) >= 0
    assert calls == [("conversation_get", "test-session")] * 3


@pytest.mark.parametrize(
    "matches,expected",
    [
        (None, "Meko lookup unconfirmed."),
        ([], "Meko returned no matching prior label."),
        (
            ["VFG1 | scene change | expected activity"],
            "earlier labels (expected activity). Assess this event separately.",
        ),
    ],
)
def test_review_facts_follow_capture_and_lookup(matches, expected):
    from backend.api.inspection import Case, review_text

    case = Case(**{**payload, "light": 45, "time": 3.0, "change": 10.2, "threshold": 5})
    text = review_text(case, "scene change", matches, " replay ")
    assert "3.0s, scene change with 10.2% change and a 5% threshold" in text
    assert expected in text and "Review the frames" in text


def test_untrusted_model_prose_is_not_an_inspection_result():
    from backend.api.inspection import Case, review_text

    with pytest.raises(ValueError, match="Unrecognized review step"):
        review_text(
            Case(**payload),
            "low light",
            None,
            "REPLAY. The prior label confirms a defect.",
        )
