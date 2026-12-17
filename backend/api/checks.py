"""Optional one-shot provider checks. Only generated test inputs leave the service."""

import base64
import io
import os

from fastapi import HTTPException
from PIL import Image

from .inspection import nim_key
from .support import Question, ask_nim, speak
from .workspace import database


def probe():
    run = os.getenv("VENTURO_PROVIDER_CHECK")
    if not run:
        return
    try:
        with database() as db:
            db.execute(
                "create table if not exists vt_checks (run text primary key, checked timestamptz default now())"
            )
            if not db.execute(
                "insert into vt_checks(run) values (%s) on conflict do nothing", (run,)
            ).rowcount:
                return
    except HTTPException:
        print("Venturo probe: database unavailable", flush=True)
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
