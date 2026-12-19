"""Offline integration test of browser, video, FastAPI and simulated provider boundaries.

Requires a production build, Chromium, Python Playwright and FFmpeg with libx264.
External accounts and real feeds are never used.
"""

import argparse
import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

import uvicorn
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
SAMPLE = ROOT / "frontend/public/capping.webm"
KEY = "test-only-validation-placeholder"


def validate_visibility(page, media):
    """Repeat four controlled visibility probes. The threshold isolates image quality."""
    for condition, effect, expected in (
        ("normal lighting", "null", "within threshold"),
        ("darkened", "eq=brightness=-0.7", "low light"),
        ("washed out", "eq=brightness=0.8", "overexposure"),
        ("lost detail", "drawbox=color=gray:t=fill", "low detail"),
    ):
        clip = media / "visibility.webm"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(SAMPLE),
                "-t",
                "4",
                "-an",
                "-vf",
                effect,
                "-c:v",
                "libvpx",
                "-threads",
                "2",
                "-deadline",
                "realtime",
                str(clip),
            ],
            check=True,
        )
        page.get_by_label("Choose video").set_input_files(clip)
        page.locator("input[type=range]").fill("100")
        for t in [1, 1.5, 2, 2.5, 3, 3.5]:
            page.wait_for_function(
                'target=>document.querySelector("video").currentTime>=target', arg=t
            )
            result = page.get_by_test_id("signal").inner_text().lower()
            assert result == expected, (condition, t, result)
        page.get_by_role("button", name="Compare labeled intervals").click()
        labels = page.get_by_label("Interval labels (CSV)")
        labels.fill("start_s,end_s,label\n1,2,event\n1,3,normal")
        score = page.get_by_role("button", name="Score intervals")
        score.click()
        expect(page.locator(".vt-check")).to_contain_text("overlaps")
        target = "normal" if effect == "null" else "event"
        labels.fill(f"start_s,end_s,label\n1,3,{target}\n5,8,event")
        score.click()
        result = (
            "0 hits · 0 misses · 0 false alarms · 1 clear"
            if target == "normal"
            else "1 hit · 0 misses · 0 false alarms · 0 clear"
        )
        expect(page.locator(".vt-check")).to_contain_text(result + " · 1 unscored")
        with page.expect_download() as report:
            page.get_by_role("button", name="Download full validation").click()
        text = report.value.path().read_text()
        assert result in text and "Scored · 1 / 2" in text
        assert KEY not in text and "factory.invalid" not in text
        page.get_by_role("button", name="Disconnect").click()
        print("PASS", condition, flush=True)


def verify(report, media):
    from backend.api import inspection
    from backend.api.hosted import app

    memory = []
    calls = []

    async def test_context(case, signal):
        steps = []

        async def tool(name, **kw):
            calls.append(name)
            steps.append({"tool": name, "duration_ms": 0})
            if name == "conversation_create":
                return {"id": "offline-" + kw["session_id"]}
            if name == "memory_search":
                return {"results": memory}
            if name == "memory_add":
                memory.append(kw["text"])
            return {"success": True}

        result = await inspection.trace_turn(case, signal, tool)
        return {**result, "steps": steps}

    async def summary(*args):
        return {"text": "Offline provider contract test.", "tokens": 93}

    inspection.context = test_context
    inspection.summarize = summary
    server = uvicorn.Server(uvicorn.Config(app, access_log=False, log_level="warning"))
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        url = f"http://127.0.0.1:{sock.getsockname()[1]}"
        thread = threading.Thread(
            target=server.run, kwargs={"sockets": [sock]}, daemon=True
        )
        thread.start()
        for _ in range(100):
            if server.started:
                break
            time.sleep(0.05)
        assert server.started
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    executable_path=os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE"),
                    args=[
                        "--use-fake-device-for-media-stream",
                        "--use-fake-ui-for-media-stream",
                    ],
                )
                page = browser.new_page(permissions=["camera"], accept_downloads=True)
                page.set_default_timeout(12000)
                issues = []
                posts = []
                page.on("pageerror", lambda e: issues.append(str(e)))

                # The hosted desk requires an active account. Register a
                # throwaway viewer before intercepting network traffic so the
                # registration POST is not mistaken for a cloud review.
                page.goto(url + "/account")
                page.get_by_role("button", name="Create account").click()
                page.get_by_label("Email address").fill(
                    "inspector-" + secrets.token_hex(4) + "@example.invalid"
                )
                page.get_by_label("Password", exact=True).fill(secrets.token_hex(16))
                page.get_by_role("button", name="Register").click()
                expect(
                    page.get_by_role("heading", name="My workspace")
                ).to_be_visible()

                def intercept(route):
                    req = route.request
                    if req.url.startswith(url + "/"):
                        if req.method == "POST":
                            assert req.url == url + "/api/v1/review"
                            posts.append(req.post_data_json)
                        return route.continue_()
                    f = media / req.url.split("/")[-1]
                    if req.url.startswith("https://factory.invalid/") and f.name in {
                        x.name for x in media.iterdir()
                    }:
                        return route.fulfill(
                            path=str(f),
                            headers={
                                "Access-Control-Allow-Origin": url,
                                "Content-Type": "application/vnd.apple.mpegurl"
                                if f.suffix == ".m3u8"
                                else "video/MP2T",
                            },
                        )
                    issues.append("unexpected external request")
                    route.abort()

                page.route("**/*", intercept)

                def button(name):
                    return page.get_by_role("button", name=name, exact=True)

                def export():
                    with page.expect_download() as d:
                        button("Export report").click()
                    return d.value.path().read_text()

                page.goto(url + "/inspect")
                page.get_by_label("Choose video").set_input_files(SAMPLE)
                page.locator("input[type=range]").fill("5")
                button("Capture every 2 seconds").click()
                expect(
                    page.get_by_role("heading", name="Decision log (10)", exact=True)
                ).to_be_visible(timeout=30000)
                expect(button("Stop timed capture")).to_have_count(0)
                data = export()
                assert (
                    data.count("Triage •") == 10
                    and "0 Meko conversations confirmed" in data
                    and not posts
                )
                if report:
                    Path(report).write_text(data)
                page.wait_for_function("()=>document.querySelector('video').ended")
                page.locator(".dg-log summary").last.click()
                button("Replay frame").click()
                page.wait_for_function(
                    "()=>{const v=document.querySelector('video');return v.paused && !v.seeking && v.currentTime < 5}"
                )
                expect(
                    page.locator("#preview").get_by_text("Paused at", exact=False)
                ).to_be_visible()
                page.get_by_label("Verified outcome").select_option("expected activity")
                button("Record locally").click()
                assert (
                    "This tab only" in page.locator(".dg-explain").inner_text()
                    and not posts
                )
                button("Disconnect").click()
                expect(button("Replay frame")).to_have_count(0)
                button("Network CCTV").click()
                page.get_by_label("HTTPS feed").fill(
                    "https://factory.invalid/line.m3u8"
                )
                button("Connect CCTV").click()
                button("Capture decision").click()
                button("Disconnect").click()
                assert not posts
                print(
                    "PASS timed decisions, local export, replay, local label, HLS, disconnect",
                    flush=True,
                )
                page.reload()
                button("Camera").click()
                button("Connect camera").click()
                page.locator("input[type=range]").fill("100")
                button("Capture decision").click()
                page.locator("video").evaluate(
                    "v=>v.srcObject.getVideoTracks()[0].dispatchEvent(new Event('ended'))"
                )
                expect(page.get_by_role("alert")).to_contain_text("Camera disconnected")
                expect(button("Capture decision")).to_be_disabled()
                button("Recording").click()
                page.get_by_label("Operator key").fill(KEY)
                button("Review selected decision").click()
                expect(page.get_by_role("status")).to_contain_text("Offline provider")
                assert not memory
                page.get_by_label("Verified outcome").select_option(
                    "inspection required"
                )
                button("Approve and save to Meko").click()
                expect(page.get_by_role("status")).to_contain_text("Saved")
                assert len(memory) == 1 and calls.count("memory_add") == 1
                page.get_by_label("Reviewer").select_option("shift-b")
                button("Camera").click()
                button("Connect camera").click()
                button("Capture decision").click()
                button("Disconnect").click()
                button("Review selected decision").click()
                expect(page.get_by_role("status")).to_contain_text("VFG1")
                assert posts[-1]["agent"] == "shift-b"
                assert (
                    posts[0]["decision_id"]
                    == posts[1]["decision_id"]
                    != posts[2]["decision_id"]
                )
                assert len(posts) == 3 and len(memory) == 1 and not issues, issues
                data = export()
                assert (
                    "2 Meko conversations confirmed" in data
                    and "1 memory write confirmed" in data
                    and "93 NVIDIA tokens" in data
                )
                assert KEY not in data and "factory.invalid" not in data
                assert all(
                    x not in json.dumps(posts)
                    for x in [KEY, "factory.invalid", "webm", "data:image"]
                )
                print(
                    "PASS device loss, two shifts, approval and redaction using offline provider doubles"
                )
                page.reload()
                validate_visibility(page, media)
                assert not issues and len(posts) == 3
                browser.close()
        finally:
            server.should_exit = True
            thread.join(5)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--report")
    args = parser.parse_args()
    from urllib.parse import urlparse

    db = os.environ.get("TEST_DATABASE_URL", "")
    if urlparse(db).hostname != "127.0.0.1":
        raise RuntimeError(
            "Set TEST_DATABASE_URL to a disposable loopback PostgreSQL instance"
        )
    os.environ.pop("VENTURO_ORIGIN", None)
    os.environ.update(
        {
            "DATABASE_URL": db,
            "VENTURO_ADMIN_EMAIL": "admin@example.invalid",
            "VENTURO_ADMIN_PASSWORD": secrets.token_hex(24),
            "VENTURO_PROVIDER_CHECK": "",
            "VFG_OPERATOR_TOKEN": KEY,
            "VFG_VISION_BACKEND": "synthetic",
            "MEKO_API_KEY": "offline",
            "MEKO_DATAPACK_ID": "offline",
            "NVIDIA_API_KEY": "offline",
        }
    )
    with tempfile.TemporaryDirectory() as temp:
        subprocess.run(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-i",
                str(SAMPLE),
                "-t",
                "8",
                "-an",
                "-c:v",
                "libx264",
                "-preset",
                "ultrafast",
                "-g",
                "24",
                "-f",
                "hls",
                "-hls_time",
                "2",
                str(Path(temp) / "line.m3u8"),
            ],
            check=True,
        )
        verify(args.report, Path(temp))
