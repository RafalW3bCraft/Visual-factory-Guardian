"""Run independent UI sessions on a disposable local production build. Never load test Render."""

import argparse
import asyncio
import json
import os
import secrets
import socket
import statistics
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
MOVIE = ROOT / "frontend/public/capping.webm"
MODES = [
    "factory",
    "local-file",
    "device",
    "https-gateway",
    "invalid-url",
    "invalid-file",
    "centre",
    "export",
]
WIDTHS = [360, 390, 430, 768, 1024, 1280, 1440, 1536]


async def signup_state(browser, base):
    """Register one throwaway account and reuse its cookie for this worker."""
    ctx = await browser.new_context(viewport={"width": 1280, "height": 830})
    page = await ctx.new_page()
    page.set_default_timeout(12000)
    await page.goto(base + "/account")
    await page.get_by_role("button", name="Create account").click()
    await page.get_by_label("Email address").fill(
        "journey-" + secrets.token_hex(6) + "@example.invalid"
    )
    await page.get_by_label("Password", exact=True).fill(secrets.token_hex(16))
    await page.get_by_role("button", name="Register").click()
    await expect(page.get_by_role("heading", name="My workspace")).to_be_visible(
        timeout=30000
    )
    state = await ctx.storage_state()
    await ctx.close()
    return state


async def execute(base, n, workers, screens):
    jobs = asyncio.Queue()
    for i in range(n):
        jobs.put_nowait(i)
    results = []
    expect.set_options(timeout=15000)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(
            executable_path=os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE"),
            args=[
                "--use-fake-device-for-media-stream",
                "--use-fake-ui-for-media-stream",
                "--disable-dev-shm-usage",
            ],
        )

        state = await signup_state(browser, base)

        async def worker():
            while True:
                try:
                    i = jobs.get_nowait()
                except asyncio.QueueEmpty:
                    return
                mode = MODES[i % len(MODES)]
                width = WIDTHS[(i + i // 8) % 8]
                ctx = await browser.new_context(
                    viewport={"width": width, "height": 830},
                    permissions=["camera"],
                    accept_downloads=True,
                    storage_state=state,
                )
                start = time.monotonic()
                errors = []
                record = {"session": i + 1, "mode": mode, "width": width}
                try:
                    page = await ctx.new_page()
                    page.set_default_timeout(12000)
                    page.on("pageerror", lambda e, errors=errors: errors.append(str(e)))
                    page.on(
                        "request",
                        lambda req, errors=errors: (
                            errors.append("unexpected post")
                            if req.method == "POST"
                            else None
                        ),
                    )

                    def button(name, page=page):
                        return page.get_by_role("button", name=name, exact=True)

                    if mode == "factory":
                        await page.goto(base + "/")
                        await page.get_by_role(
                            "link", name="Recording", exact=True
                        ).click()
                    else:
                        await page.goto(base + "/inspect")
                    await expect(
                        page.get_by_role("heading", name="Inspection desk")
                    ).to_be_visible()
                    assert await page.evaluate(
                        "document.documentElement.scrollWidth<=innerWidth+1"
                    ), "horizontal overflow"
                    if screens and i in [0, 6]:
                        await page.screenshot(path=f"/tmp/desk-{i}.png", full_page=True)
                    if mode in ["invalid-url", "https-gateway"]:
                        await button("Network CCTV").click()
                        field = page.get_by_label("HTTPS feed")
                        if mode == "invalid-url":
                            await field.fill(
                                [
                                    "rtsp://device.invalid/live",
                                    "http://camera.invalid",
                                    "https://youtu.be/clip",
                                    "bad",
                                    "https://user:pass@invalid.test/live",
                                ][i // 8 % 5]
                            )
                            await button("Connect CCTV").click()
                            await expect(page.get_by_role("alert")).to_be_visible()
                            await expect(button("Capture decision")).to_be_disabled()
                        else:
                            await page.route(
                                "https://gateway.invalid/line.webm",
                                lambda route: route.fulfill(
                                    path=str(MOVIE),
                                    headers={
                                        "Access-Control-Allow-Origin": "*",
                                        "Content-Type": "video/webm",
                                    },
                                ),
                            )
                            await field.fill("https://gateway.invalid/line.webm")
                            await button("Connect CCTV").click()
                    elif mode in ["local-file", "invalid-file"]:
                        field = page.locator("input[type=file]")
                        if mode == "invalid-file":
                            await field.set_input_files(
                                {
                                    "name": "invalid.webm",
                                    "mimeType": "video/webm",
                                    "buffer": b"bad",
                                }
                            )
                            await expect(page.get_by_role("alert")).to_be_visible()
                            await expect(button("Capture decision")).to_be_disabled()
                        else:
                            await field.set_input_files(str(MOVIE))
                    elif mode == "device":
                        await button("Camera").click()
                        await button("Connect camera").click()
                    else:
                        await page.get_by_label("Choose video").set_input_files(MOVIE)
                    if mode.startswith("invalid"):
                        await button("Recording").click()
                        await expect(page.get_by_role("alert")).to_have_count(0)
                    else:
                        if mode == "centre":
                            await page.get_by_label("Inspection area").select_option(
                                "centre"
                            )
                        await page.locator("input[type=range]").fill(str(1 + i % 97))
                        await page.get_by_label("Reviewer").select_option(
                            "shift-b" if i // 8 % 2 else "shift-a"
                        )
                        await expect(button("Capture decision")).to_be_enabled(
                            timeout=11000
                        )
                        await button("Capture decision").click()
                        await page.locator(".dg-log summary").first.click()
                        await expect(page.locator("details[open]")).to_contain_text(
                            "samples"
                        )
                        record["signal"] = await page.get_by_test_id(
                            "signal"
                        ).inner_text()
                        if mode == "export":
                            async with page.expect_download() as download:
                                await button("Export report").click()
                            path = await (await download.value).path()
                            report = path.read_text()
                            assert (
                                "Vision" in report
                                and "Local recording" in report
                                and "capping.webm" not in report
                                and "Operator key" not in report
                            )
                        if screens and i == 6:
                            await page.screenshot(
                                path="/tmp/desk-running.png", full_page=True
                            )
                        await button("Disconnect").click()
                        await expect(button("Capture decision")).to_be_disabled()
                        assert await page.locator("video").evaluate(
                            "v=>!v.srcObject && !v.getAttribute('src')"
                        )
                    assert not errors, errors
                    record["passed"] = True
                except Exception as exc:  # noqa: BLE001 - record any failed journey for diagnosis
                    record.update(passed=False, error=str(exc)[:250])
                    print("FAILED", record, flush=True)
                finally:
                    record["elapsed_ms"] = round((time.monotonic() - start) * 1000)
                    results.append(record)
                    await ctx.close()
                    if len(results) % 40 == 0:
                        print(len(results), "complete", flush=True)

        await asyncio.gather(*(worker() for _ in range(workers)))
        await browser.close()
    return sorted(results, key=lambda d: d["session"])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--count", type=int, default=400)
    parser.add_argument("--workers", type=int, default=5)
    parser.add_argument("--screens", action="store_true")
    parser.add_argument("--out", default="/tmp/venturo-results.json")
    args = parser.parse_args()
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    base = f"http://127.0.0.1:{port}"
    clean = {
        k: v
        for k, v in os.environ.items()
        if not k.startswith(("NVIDIA_", "MEKO_", "VFG_"))
    }
    with subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "backend.api.hosted:app",
            "--port",
            str(port),
            "--no-access-log",
        ],
        cwd=ROOT,
        env=clean,
    ) as proc:
        try:
            client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            for _ in range(120):
                try:
                    with client.open(base + "/readyz", timeout=2) as r:
                        if r.status == 200:
                            break
                except OSError:
                    time.sleep(0.25)
            else:
                raise RuntimeError("Start failed. Build frontend first.")
            results = asyncio.run(execute(base, args.count, args.workers, args.screens))
        finally:
            proc.terminate()
    out = {
        "runs": len(results),
        "passed": sum(d["passed"] for d in results),
        "workers": args.workers,
        "median_ms": statistics.median(d["elapsed_ms"] for d in results),
    }
    print(out)
    Path(args.out).write_text(
        json.dumps({"summary": out, "results": results}, indent=2)
    )
    if out["passed"] != args.count:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
