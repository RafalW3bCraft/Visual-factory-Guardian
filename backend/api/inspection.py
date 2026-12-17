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
MEKO_URL = "https://mcp.mekodata.ai/mcp"
NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions"


class Case(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, strict=True)
    source: Literal["file", "sample", "camera", "gateway"]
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


@router.get("/providers")
def providers():
    return {
        "meko": bool(os.getenv("MEKO_API_KEY") and os.getenv("MEKO_DATAPACK_ID")),
        "nvidia": bool(os.getenv("NVIDIA_API_KEY")),
        "operator": len(os.getenv("VFG_OPERATOR_TOKEN", "").strip()) >= 24,
    }


def decoded(result):
    if result.isError:
        raise ValueError("Provider declined operation")
    if result.structuredContent:
        return result.structuredContent
    parts = [v.text for v in result.content if v.type == "text"]
    if not parts:
        raise ValueError("Empty tool result")
    try:
        return json.loads(parts[0])
    except ValueError:
        return parts


def conversation_id(data):
    if isinstance(data, dict):
        for name in ("conversation_id", "id"):
            if data.get(name):
                return str(data[name])
        for name in ("data", "conversation", "result"):
            if name in data:
                return conversation_id(data[name])
    raise ValueError("No conversation identifier")


async def context(case, signal):
    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client

    agent = "guardian-" + case.agent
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

                async def tool(name, **kw):
                    result = decoded(
                        await session.call_tool(
                            name, {"datapack_id": datapack, "agent_id": agent, **kw}
                        )
                    )
                    if isinstance(result, dict) and (
                        result.get("error") or result.get("success") is False
                    ):
                        raise ValueError("Meko returned an error")
                    return result

                cid = conversation_id(
                    await tool(
                        "conversation_create",
                        session_id=str(uuid.uuid4()),
                        title="Guardian " + case.agent,
                    )
                )
                query = "VFG1 | " + signal
                found = await tool(
                    "context_search",
                    conversation_id=cid,
                    query=query,
                    limit=5,
                    force_source="memory",
                )
                # Never relay free-form datapack content, documents or prompts.
                data = json.dumps(found, ensure_ascii=False)
                if re.search(
                    r'"(?:status|source_status)"\s*:\s*"(?:error|failed|unavailable|skipped)"',
                    data,
                ):
                    raise ValueError("Meko search was unavailable")
                pattern = (
                    re.escape(query)
                    + r" \| (?:camera issue|expected activity|inspection required)\b"
                )
                matches = list(dict.fromkeys(re.findall(pattern, data)))[:5]
                record = query + " | " + case.verdict if case.approved else ""
                await tool(
                    "conversation_add_message",
                    conversation_id=cid,
                    input="Review " + signal + " from " + case.source,
                    output=f"{len(matches)} matching outcomes. "
                    + (record or "Awaiting operator review."),
                )
                if record:
                    await tool("memory_add", conversation_id=cid, text=record)
                return {
                    "conversation": cid,
                    "query": query,
                    "matches": matches,
                    "saved": bool(record),
                }


async def summarize(case, signal, matches):
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(
            NVIDIA_URL,
            headers={"Authorization": "Bearer " + os.environ["NVIDIA_API_KEY"]},
            json={
                "model": os.getenv(
                    "NVIDIA_MODEL", "nvidia/nemotron-3.5-lightning-30b-a3b"
                ),
                "messages": [
                    {
                        "role": "system",
                        "content": "Summarize the supplied visual measurements and past classifications for a human inspector in two sentences. Emphasize uncertainty. You have no images or sensor data. Never infer a defect, safety, a cause or machine operating instructions.",
                    },
                    {
                        "role": "user",
                        "content": json.dumps(
                            {
                                "signal": signal,
                                "measurements": case.model_dump(
                                    exclude={"verdict", "approved"}
                                ),
                                "prior_labels": matches,
                            }
                        ),
                    },
                ],
                "max_tokens": 640,
                "temperature": 0.15,
            },
        )
        response.raise_for_status()
        data = response.json()
        text = data["choices"][0]["message"]["content"].strip()
        if not text or "<think>" in text:
            raise ValueError("Missing final response")
        return {"text": text[:900], "tokens": data.get("usage", {}).get("total_tokens")}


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
    start = time.monotonic()
    while recent and start - recent[0] > 60:
        recent.popleft()
    if len(recent) >= 15:
        raise HTTPException(429, "Review limit reached. Try later.")
    recent.append(start)
    signal = classify(case)
    result = {"signal": signal, "context": None, "summary": None, "warnings": []}
    if flags["meko"]:
        try:
            result["context"] = await asyncio.wait_for(context(case, signal), 25)
        except Exception:  # noqa: BLE001 - redact third-party failures including nested SDK errors
            result["warnings"].append(
                "Meko could not confirm this operation. Check the datapack before retrying."
            )
    if flags["nvidia"] and not case.approved:
        try:
            result["summary"] = await asyncio.wait_for(
                summarize(case, signal, (result["context"] or {}).get("matches", [])),
                23,
            )
        except Exception:  # noqa: BLE001 - redact third-party failures including nested SDK errors
            result["warnings"].append("NVIDIA summary unavailable.")
    result["duration_ms"] = round((time.monotonic() - start) * 1000)
    return result
