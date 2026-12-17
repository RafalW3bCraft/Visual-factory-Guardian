import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from backend.api import checks


@pytest.mark.parametrize(
    "payload,failed,expected",
    [
        ({"datapack_id": "target"}, False, "datapack verified"),
        ({"data": {"datapack": {"id": "target"}}}, False, "datapack verified"),
        ({"result": [{"datapackId": "target"}]}, False, "datapack verified"),
        ({"result": '{"id":"target"}'}, False, "datapack verified"),
        ({"ok": False, "id": "target", "message": "quota"}, False, "rate limit"),
        (
            {"status": "failed", "id": "target", "message": "unauthorized"},
            False,
            "authentication",
        ),
        ({"id": "other"}, False, "datapack mismatch"),
        ({"error": "forbidden", "id": "target"}, False, "access denied"),
        ({"id": "target"}, True, "request declined"),
        (
            {"success": False, "id": "target", "message": "permission denied"},
            False,
            "access denied",
        ),
    ],
)
def test_datapack_probe(payload, failed, expected):
    session = AsyncMock()
    session.call_tool.return_value = SimpleNamespace(
        isError=failed, structuredContent=payload
    )
    assert asyncio.run(checks.check_datapack(session, "target")) == expected
    session.call_tool.assert_awaited_once_with(
        "datapack_describe", {"datapack_id": "target"}
    )


def test_meko_transport_does_not_leak_errors(monkeypatch, capsys):
    monkeypatch.setenv("MEKO_API_KEY", "test-value")

    def unavailable(**kwargs):
        raise RuntimeError(str(kwargs))

    monkeypatch.setattr(checks, "httpx", SimpleNamespace(AsyncClient=unavailable))
    assert asyncio.run(checks.check_meko()) == "unavailable"
    assert "test-value" not in str(capsys.readouterr())


def test_meko_uses_separate_once_only_marker(monkeypatch, capsys):
    from contextlib import contextmanager
    from unittest.mock import MagicMock

    seen = {"prior"}

    def execute(query, args=None):
        if not args:
            return
        fresh = args[0] not in seen
        seen.add(args[0])
        return SimpleNamespace(rowcount=int(fresh))

    @contextmanager
    def database():
        yield SimpleNamespace(execute=execute)

    monkeypatch.setattr(checks, "database", database)
    monkeypatch.setenv("VENTURO_PROVIDER_CHECK", "prior")
    monkeypatch.setenv("MEKO_API_KEY", "test")
    monkeypatch.setenv("MEKO_DATAPACK_ID", "target")
    verify = AsyncMock(return_value="datapack verified")
    model = MagicMock()
    monkeypatch.setattr(checks, "check_meko", verify)
    monkeypatch.setattr(checks, "nim_key", model)
    checks.probe()
    checks.probe()
    verify.assert_awaited_once()
    model.assert_not_called()
    assert capsys.readouterr().out == "Venturo probe: Meko datapack verified\n"


@pytest.mark.parametrize(
    "row,expected",
    [
        ({"id": "target"}, "datapack verified by name and ID"),
        ({"id": "wrong"}, "unconfirmed search"),
        ({"metadata": {"datapack_id": "target"}}, "unconfirmed search"),
        ({"error": "forbidden", "datapack_id": "target"}, "unconfirmed search"),
    ],
)
def test_scoped_search_requires_identity(row, expected):
    session = AsyncMock()
    session.call_tool.side_effect = [
        SimpleNamespace(isError=False, structuredContent={"name": "Venturo Tech"}),
        SimpleNamespace(isError=False, structuredContent={"datapacks": [row]}),
    ]
    assert asyncio.run(checks.check_datapack(session, "target")) == expected
    session.call_tool.assert_awaited_with(
        "datapack_search", {"name": "Venturo Tech", "limit": 5}
    )


def test_failed_description_is_never_identity_evidence():
    session = AsyncMock()
    session.call_tool.side_effect = [
        SimpleNamespace(
            isError=False,
            structuredContent={"error": "conversation_id required", "id": "target"},
        ),
        SimpleNamespace(
            isError=False,
            structuredContent={"error": "agent_id user-private", "id": "target"},
        ),
    ]
    assert (
        asyncio.run(checks.check_datapack(session, "target"))
        == "conversation required / search agent required"
    )
