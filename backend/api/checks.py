"""Optional one-shot provider checks. Only generated test inputs leave the service."""

import asyncio
import base64
import io
import json
import os
import uuid

import httpx
from fastapi import HTTPException
from PIL import Image

from .inspection import MEKO_URL, conversation_id, decoded, nim_key
from .support import Question, ask_nim, speak
from .workspace import database


def rejected(result):
    return isinstance(result, dict) and (
        result.get("error")
        or result.get("success") is False
        or result.get("ok") is False
        or result.get("status") in ("error", "failed", "unavailable")
    )


def datapack_ids(result, depth=0):
    """Inspect identity fields only. Ignore IDs in instructions, echoes and metadata."""
    if depth > 6:
        return
    if isinstance(result, str) and len(result) <= 65536:
        try:
            yield from datapack_ids(json.loads(result), depth + 1)
        except (ValueError, RecursionError):
            return
    if isinstance(result, list):
        for entry in result[:20]:
            yield from datapack_ids(entry, depth + 1)
    if not isinstance(result, dict):
        return
    if rejected(result):
        return
    identity = result.get("datapack_id") or result.get("datapackId") or result.get("id")
    if isinstance(identity, str) and identity:
        yield identity
        return
    for key in (
        "datapack",
        "datapacks",
        "data",
        "result",
        "results",
        "items",
        "rows",
        "output",
    ):
        if key in result:
            yield from datapack_ids(result[key], depth + 1)


def failure_hint(result):
    """Return only fixed diagnostics, never provider text or identifiers."""
    text = json.dumps(result, ensure_ascii=True).lower()
    for hint, words in (
        (
            "conversation required",
            ("conversation_id", "conversation id", "conversation_create"),
        ),
        ("agent required", ("agent_id", "agent id")),
        (
            "authentication",
            (
                "unauthorized",
                "unauthenticated",
                "invalid token",
                "api key",
                "authentication",
            ),
        ),
        ("access denied", ("permission", "forbidden", "access denied")),
        ("rate limit", ("rate_limit", "quota", "too many requests")),
        ("missing datapack", ("not_found", "not found")),
        ("invalid request", ("invalid", "argument", "validation")),
    ):
        if any(w in text for w in words):
            return hint
    return "unconfirmed response"


async def verify_connection(session, target):
    # Meko Cloud requires a conversation for tool access. Deduplicate across releases.
    created = await session.call_tool(
        "conversation_create",
        {
            "datapack_id": target,
            "agent_id": "venturo-connectivity",
            "session_id": str(
                uuid.uuid5(uuid.NAMESPACE_URL, "venturo:connectivity:" + target)
            ),
            "title": "Venturo Tech connection check (no inspections)",
        },
    )
    if created.isError:
        return "connection conversation declined"
    data = decoded(created)
    if rejected(data):
        return "connection conversation " + failure_hint(data)
    try:
        cid = conversation_id(data)
    except ValueError:
        return "missing connection conversation ID"
    return await check_datapack(session, target, cid)


async def check_datapack(session, target, cid):
    """Verify the configured ID without creating a conversation or memory."""
    response = await session.call_tool(
        "datapack_describe", {"datapack_id": target, "conversation_id": cid}
    )
    if response.isError:
        return "request declined"
    result = decoded(response)
    ids = set(datapack_ids(result))
    if ids:
        return "datapack verified" if ids == {target} else "datapack mismatch"
    # Some Cloud responses contain descriptive metadata without the primary key.
    # Search for the exact project only, then require the configured UUID in a result.
    if rejected(result):
        reason = failure_hint(result)
        if reason in ("authentication", "access denied", "rate limit"):
            return reason
    else:
        reason = "no ID"
    listing = await session.call_tool(
        "datapack_search", {"name": "Venturo Tech", "limit": 5, "conversation_id": cid}
    )
    if listing.isError:
        return reason + " / search declined"
    candidates = decoded(listing)
    if target in datapack_ids(candidates):
        return "datapack verified by name and ID" + (
            " (description declined)" if rejected(result) else ""
        )
    if rejected(candidates):
        return reason + " / search " + failure_hint(candidates)
    return "unconfirmed search"


async def check_meko():
    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client

    headers = {"Authorization": "Bearer " + os.environ["MEKO_API_KEY"]}
    try:
        async with (
            asyncio.timeout(24),
            httpx.AsyncClient(
                headers=headers, timeout=12, follow_redirects=False
            ) as client,
            streamable_http_client(MEKO_URL, http_client=client) as (reader, writer, _),
            ClientSession(reader, writer) as session,
        ):
            await session.initialize()
            return await verify_connection(session, os.environ["MEKO_DATAPACK_ID"])
    except Exception:  # noqa: BLE001 - contain MCP task groups at this logging boundary
        # Provider errors may contain authorization headers or customer metadata.
        return "unavailable"


def probe():
    run = os.getenv("VENTURO_PROVIDER_CHECK")
    if not run:
        return
    try:
        with database() as db:
            db.execute(
                "create table if not exists vt_checks (run text primary key, checked timestamptz default now())"
            )

            def claim(name):
                return bool(
                    db.execute(
                        "insert into vt_checks(run) values (%s) on conflict do nothing",
                        (name,),
                    ).rowcount
                )

            model_check = claim(run)
            meko_check = (
                os.getenv("MEKO_API_KEY")
                and os.getenv("MEKO_DATAPACK_ID")
                and claim(run + ":meko:v4")
            )
    except HTTPException:
        print("Venturo probe: database unavailable", flush=True)
        return
    if meko_check:
        print("Venturo probe: Meko " + asyncio.run(check_meko()), flush=True)
    if not model_check:
        return
    print("Venturo probe: storage ready", flush=True)
    buf = io.BytesIO()
    Image.new("RGB", (320, 240), (10, 20, 180)).save(buf, "JPEG")
    image = base64.b64encode(buf.getvalue()).decode()

    def check(name, fn):
        try:
            response = fn()
            result = "responded"
            if name == "vision":
                result = (
                    "blue detected"
                    if "blue" in response["answer"].lower()
                    else "unexpected color"
                )
        except HTTPException as ex:
            result = "unavailable"
            if ex.__context__ and getattr(ex.__context__, "response", None) is not None:
                upstream = ex.__context__.response
                result = "HTTP " + str(upstream.status_code)
                if upstream.status_code == 410:
                    message = upstream.text.lower()
                    if any(
                        s in message
                        for s in (
                            "retired",
                            "deprecated",
                            "decommissioned",
                            "end of life",
                        )
                    ):
                        result += " model retired"
                    elif any(
                        s in message
                        for s in (
                            "permission",
                            "eligib",
                            "account access",
                            "verification",
                        )
                    ):
                        result += " access issue"
        except (ValueError, TypeError, RuntimeError, OSError):
            result = "invalid response"
        print("Venturo probe: " + name + " " + result, flush=True)

    if nim_key():
        check(
            "text",
            lambda: ask_nim(
                Question(question="Name one way to view a local recording.")
            ),
        )
        check(
            "vision",
            lambda: ask_nim(
                Question(
                    question="What color is the test frame? Give one word.", jpeg=image
                )
            ),
        )
    if os.getenv("ASSEMBLYAI_API_KEY"):
        check("voice", lambda: speak("Venturo Tech. Voice check."))
