"""Opt-in cloud review. Only bounded numeric signals and fixed decisions cross the boundary."""

import asyncio
import json
import os
import re
import secrets
import time
import uuid
from collections import deque
from typing import Literal

import httpx
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

router = APIRouter(prefix="/api/v1")
recent = deque()
# Single-worker pilot. Retain a bounded write guard for ambiguous provider timeouts.
approvals: dict[str, float] = {}
reviewed: dict[str, float] = {}
MEKO_URL = "https://mcp.mekodata.ai/mcp"
NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions"


class Case(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, strict=True)
    decision_id: str = Field(
        pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$"
    )
    source: Literal["file", "camera", "gateway"]
    zone: Literal["full", "centre"]
    agent: Literal["shift-a", "shift-b"]
    light: float = Field(ge=0, le=100)
    change: float = Field(ge=0, le=100)
    detail: float = Field(ge=0, le=100)
    threshold: int = Field(ge=1, le=100)
    samples: int = Field(ge=2, le=10000000)
    time: float = Field(ge=0, le=1e8)
    verdict: (
        Literal["camera issue", "expected activity", "inspection required"] | None
    ) = None
    approved: bool = False

    @model_validator(mode="after")
    def confirm(self):
        if self.approved != bool(self.verdict):
            raise ValueError(
                "An explicit operator decision and confirmation are both required"
            )
        return self


def classify(case):
    if case.light < 25:
        return "low light"
    if case.light > 93:
        return "overexposure"
    if case.detail < 0.7:
        return "low detail"
    if case.change >= case.threshold:
        return "scene change"
    return "within threshold"


def nim_key():
    return (os.getenv("NVIDIA_API_KEY") or os.getenv("NVIDA_API_KEY") or "").strip()


@router.get("/providers")
def providers():
    return {
        **({"workspace": True} if os.getenv("VENTURO_ORIGIN") else {}),
        "meko": bool(os.getenv("MEKO_API_KEY") and os.getenv("MEKO_DATAPACK_ID")),
        "nvidia": bool(nim_key()),
        "operator": len(os.getenv("VFG_OPERATOR_TOKEN", "").strip()) >= 24,
    }


def decoded(result):
    if result.isError:
        raise ValueError("Provider declined operation")
    if result.structuredContent:
        payload = result.structuredContent
        if set(payload) == {"result"} and isinstance(payload["result"], str):
            return json.loads(payload["result"])
        return payload
    parts = [v.text for v in result.content if v.type == "text"]
    if not parts:
        raise ValueError("Empty tool result")
    try:
        return json.loads(parts[0])
    except ValueError:
        raise ValueError("Provider did not return structured data") from None


def conversation_id(data):
    if isinstance(data, dict):
        for name in ("conversation_id", "id"):
            if data.get(name):
                return str(data[name])
        for name in ("data", "conversation", "result"):
            if name in data:
                return conversation_id(data[name])
    raise ValueError("No conversation identifier")


def session_key(case: Case) -> str:
    # Re-open the precise same Meko conversation for review, retry and approval.
    data = case.model_dump_json(exclude={"approved", "verdict"})
    return str(uuid.uuid5(uuid.NAMESPACE_URL, "venturo:v2:" + data))


def route_for(signal, matches):
    if signal in {"low light", "overexposure", "low detail"}:
        return "Check camera quality"
    if signal == "scene change" or any(
        m.endswith("inspection required") for m in matches
    ):
        return "Queue human inspection"
    if any(m.endswith("camera issue") for m in matches):
        return "Check camera quality"
    return "Log for routine review"


async def trace_turn(case, signal, tool):
    sid = session_key(case)
    cid = conversation_id(
        await tool(
            "conversation_create",
            session_id=sid,
            title=f"Venturo Tech {case.agent} · {case.decision_id[:8]}",
        )
    )
    if not re.fullmatch(r"[a-zA-Z0-9._:-]{1,150}", cid):
        raise ValueError("Invalid conversation identifier")
    query = "VFG1 | " + signal
    # Only search memory. An intentionally skipped knowledge or conversation
    # source in context_search must never invalidate a successful memory lookup.
    found = await tool("memory_search", conversation_id=cid, query=query, limit=5)
    if (
        not isinstance(found, dict)
        or found.get("error")
        or found.get("detail")
        or not isinstance(found.get("results"), list)
    ):
        raise ValueError("Meko memory results unavailable")
    # Never route on provider metadata, excerpts or unrelated free-form notes.
    matches = []
    for item in found["results"]:
        if isinstance(item, dict):
            item = item.get("memory") or item.get("text") or item.get("content")
        if (
            isinstance(item, str)
            and item.strip()
            in {
                query + " | " + label
                for label in (
                    "camera issue",
                    "expected activity",
                    "inspection required",
                )
            }
            and item.strip() not in matches
        ):
            matches.append(item.strip())
    route = route_for(signal, matches)
    stage = "approval" if case.approved else "review"
    record = query + " | " + case.verdict if case.approved else ""
    metrics = (
        f"{case.source}, {case.zone} view at {case.time}s. "
        f"{case.samples} samples, light {case.light}%, detail {case.detail}%, "
        f"change {case.change}%, threshold {case.threshold}%."
    )
    await tool(
        "conversation_add_message",
        conversation_id=cid,
        seed=str(uuid.uuid5(uuid.UUID(sid), stage)),
        input=f"Review inspection {case.decision_id}.",
        output=f"{metrics} Visual signal: {signal}. Prior labels: {matches}. Route: {route}. "
        + (
            f"Operator outcome: {case.verdict}." if record else "Awaiting human review."
        ),
        metadata={"decision_id": case.decision_id, "stage": stage, "shift": case.agent},
    )
    if record:
        await tool(
            "memory_add",
            conversation_id=cid,
            text=record,
            metadata={"decision_id": case.decision_id},
        )
    return {
        "conversation": cid,
        "query": query,
        "matches": matches,
        "saved": bool(record),
        "route": route,
    }


def wire_arguments(properties, args):
    """Adapt only the declared wire types. Keep retry seeds stable per stage."""
    data = dict(args)
    if "metadata" in data and properties.get("metadata", {}).get("type") != "object":
        data["metadata"] = json.dumps(data["metadata"], separators=(",", ":"))
    if "seed" in data and properties.get("seed", {}).get("type") in (
        "integer",
        "number",
    ):
        data["seed"] = uuid.UUID(data["seed"]).int % (2**31 - 1)
    return data


def rejection_kind(raw):
    """Only allow fixed, non-sensitive categories in service logs."""
    text = " ".join(p.text[:500] for p in raw.content if p.type == "text").lower()
    for name in (
        "seed",
        "metadata",
        "missing required",
        "agent_id_mismatch",
        "invalid_argument",
        "permission",
        "quota",
        "rate_limit",
        "not_found",
        "validation",
        "timeout",
    ):
        if name in text:
            return name
    return "unclassified"


async def verify_turn(read, kw):
    """Wait for an accepted message to become visible. Never repeat a write."""
    started = time.monotonic()
    for delay in (0, 0.7, 1.8, 3.0):
        if delay:
            await asyncio.sleep(delay)
        stored = await read(
            "conversation_get",
            conversation_id=kw["conversation_id"],
            include_messages=True,
            limit=10,
        )
        body = json.dumps(stored, ensure_ascii=False)
        has_input = kw["input"] in body
        has_output = kw["output"] in body
        if has_input and has_output:
            return round((time.monotonic() - started) * 1000)
    print(
        f"Venturo review readback mismatch input={has_input} output={has_output} messages={'messages' in body}",
        flush=True,
    )
    raise ValueError("Unconfirmed decision readback")


async def context(case, signal):
    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client

    agent = "venturo-" + case.agent
    datapack = os.environ["MEKO_DATAPACK_ID"]
    headers = {"Authorization": "Bearer " + os.environ["MEKO_API_KEY"]}
    async with httpx.AsyncClient(  # noqa: SIM117 - scope the transport inside the client lifetime
        headers=headers, timeout=12, follow_redirects=False
    ) as client:
        async with streamable_http_client(MEKO_URL, http_client=client) as (
            read,
            write,
            _,
        ):
            async with ClientSession(read, write) as session:
                await session.initialize()

                schemas = {}
                try:
                    tools = await session.list_tools()
                    schemas = {
                        t.name: t.inputSchema.get("properties", {})
                        for t in tools.tools
                        if t.name in ("conversation_add_message", "memory_add")
                    }
                except Exception:  # noqa: BLE001 - never log raw MCP diagnostics
                    # Discovery is optional. Defaults use the Cloud wire format.
                    print("Venturo MCP schema unavailable", flush=True)

                async def tool(name, **kw):
                    args = wire_arguments(schemas.get(name, {}), kw)
                    raw = await session.call_tool(
                        name, {"datapack_id": datapack, "agent_id": agent, **args}
                    )
                    try:
                        result = decoded(raw)
                    except ValueError:
                        print(
                            "Venturo MCP rejected " + name + " " + rejection_kind(raw),
                            flush=True,
                        )
                        raise
                    if not isinstance(result, (list, dict)) or (
                        isinstance(result, dict)
                        and (
                            result.get("error")
                            or result.get("success") is False
                            or result.get("ok") is False
                            or result.get("detail")
                            and not result.get("success")
                            or result.get("status")
                            in ("failed", "error", "unavailable", "skipped")
                        )
                    ):
                        print(
                            "Venturo MCP error " + name + " " + rejection_kind(raw),
                            flush=True,
                        )
                        raise ValueError("Meko returned an error")
                    return result

                steps = []

                async def timed(name, **kw):
                    begin = time.monotonic()
                    try:
                        result = await tool(name, **kw)
                    except Exception:
                        # Only the fixed operation name may leave this boundary.
                        print("Venturo review failed at " + name, flush=True)
                        raise
                    steps.append(
                        {
                            "tool": name,
                            "duration_ms": round((time.monotonic() - begin) * 1000),
                        }
                    )
                    if name == "conversation_add_message":
                        # Require independent readback from the same agent and
                        # conversation before counting a turn or writing memory.
                        elapsed = await verify_turn(tool, kw)
                        steps.append(
                            {"tool": "conversation_get", "duration_ms": elapsed}
                        )
                    return result

                try:
                    turn = await trace_turn(case, signal, timed)
                except ValueError:
                    print(
                        "Venturo last completed step "
                        + (steps[-1]["tool"] if steps else "none"),
                        flush=True,
                    )
                    raise
                return {**turn, "steps": steps}


REVIEW_STEPS = {
    "REPLAY": "Review the frames immediately before and after this capture.",
    "LIGHTING": "Check the image for shadows or glare.",
    "FOCUS": "Check whether the inspection area is in focus.",
    "COMPARE": "Compare the capture with a known normal cycle.",
}


def review_text(case: Case, signal: str, matches: list[str] | None, choice: str) -> str:
    # The model can select one suggestion. It cannot supply measurements,
    # lookup status, a verdict, or instructions for operating machinery.
    step = REVIEW_STEPS.get(choice.strip().upper())
    if not step:
        raise ValueError("Unrecognized review step")
    if matches is None:
        memory = "Meko lookup unconfirmed."
    elif not matches:
        memory = "Meko returned no matching prior label."
    else:
        labels = ", ".join(label.rsplit(" | ", 1)[-1] for label in matches)
        memory = f"Meko found earlier labels ({labels}). Assess this event separately."
    return (
        f"At {case.time}s, {signal} with {case.change}% change "
        f"and a {case.threshold}% threshold. {memory} Suggested check — {step}"
    )


async def summarize(case, signal, matches):
    model = os.getenv("NVIDIA_MODEL", "nvidia/nemotron-3.5-lightning-30b-a3b")
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(
            NVIDIA_URL,
            headers={"Authorization": "Bearer " + nim_key()},
            json={
                "model": model,
                **(
                    {"chat_template_kwargs": {"enable_thinking": False}}
                    if model.startswith("nvidia/nemotron-3")
                    else {}
                ),
                "messages": [
                    {
                        "role": "system",
                        "content": "Select the next visual check for a human inspector. REPLAY for motion, LIGHTING for light or glare, FOCUS for poor detail, COMPARE for a baseline comparison. Reply with exactly one word from REPLAY, LIGHTING, FOCUS, COMPARE.",
                    },
                    {
                        "role": "user",
                        "content": json.dumps(
                            {
                                "signal": signal,
                                "measurements": case.model_dump(
                                    exclude={"verdict", "approved", "decision_id"}
                                ),
                                "prior_labels": matches,
                            }
                        ),
                    },
                ],
                "max_tokens": 32,
                "temperature": 0,
            },
        )
        response.raise_for_status()
        data = response.json()
        text = data["choices"][0]["message"]["content"].strip()
        return {
            "text": review_text(case, signal, matches, text),
            "tokens": data.get("usage", {}).get("total_tokens"),
        }


@router.post("/review")
async def review(case: Case, authorization: str = Header(default="")):
    flags = providers()
    if not flags["operator"]:
        raise HTTPException(503, "Cloud review is disabled")
    expected = "Bearer " + os.environ["VFG_OPERATOR_TOKEN"].strip()
    if not secrets.compare_digest(authorization.encode(), expected.encode()):
        raise HTTPException(401, "Check operator access")
    if not (flags["meko"] or flags["nvidia"]) or (case.approved and not flags["meko"]):
        raise HTTPException(503, "Required service is not configured")
    return await run_review(case, flags)


async def run_review(case: Case, flags: dict, subject: str = ""):
    review_key = subject + ":" + session_key(case)
    start = time.monotonic()
    while recent and start - recent[0] > 60:
        recent.popleft()
    if len(recent) >= 15:
        raise HTTPException(429, "Review limit reached. Try later.")
    for cache in (reviewed, approvals):
        for old, stamp in list(cache.items()):
            if start - stamp > 3600:
                del cache[old]
    if case.approved:
        if review_key not in reviewed:
            raise HTTPException(412, "Review this exact capture before saving.")
        if case.decision_id in approvals:
            raise HTTPException(
                409, "Approval already attempted. Verify the Meko record."
            )
        approvals[case.decision_id] = start
    recent.append(start)
    signal = classify(case)
    result = {"signal": signal, "context": None, "summary": None, "warnings": []}
    if flags["meko"]:
        try:
            result["context"] = await asyncio.wait_for(context(case, signal), 25)
            if not case.approved:
                reviewed[review_key] = time.monotonic()
        except Exception:  # noqa: BLE001 - redact third-party failures including nested SDK errors
            result["warnings"].append(
                "Meko could not confirm this operation. Check the datapack before retrying."
            )
    if flags["nvidia"] and not case.approved:
        try:
            result["summary"] = await asyncio.wait_for(
                summarize(case, signal, (result["context"] or {}).get("matches")),
                23,
            )
        except Exception:  # noqa: BLE001 - redact third-party failures including nested SDK errors
            result["warnings"].append("NVIDIA summary unavailable.")
    result["route"] = route_for(signal, (result["context"] or {}).get("matches", []))
    result["duration_ms"] = round((time.monotonic() - start) * 1000)
    return result
