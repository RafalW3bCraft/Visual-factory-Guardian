"""Optional one-shot provider checks. Only generated test inputs leave the service."""

import asyncio
import base64
import io
import os

import httpx
from fastapi import HTTPException
from PIL import Image

from .inspection import MEKO_URL, decoded, nim_key
from .support import Question, ask_nim, speak
from .workspace import database


async def check_datapack(session, target):
    """Read only the configured datapack. Never create a conversation to test a key."""
    response = await session.call_tool("datapack_describe", {"datapack_id": target})
    if response.isError:
        return "request declined"
    result = decoded(response)
    for _ in range(5):
        if (
            not isinstance(result, dict)
            or result.get("error")
            or result.get("success") is False
        ):
            break
        identity = result.get("datapack_id") or result.get("id")
        if identity:
            return "datapack verified" if identity == target else "datapack mismatch"
        result = result.get("datapack") or result.get("data") or result.get("result")
    return "unconfirmed response"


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
            return await check_datapack(session, os.environ["MEKO_DATAPACK_ID"])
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
                and claim(run + ":meko")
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
