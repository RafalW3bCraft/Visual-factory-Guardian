"""Play a repeated, licensed factory clip without seeking on a local test server."""

import os
import re
import secrets
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as temp, sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE")
    )
    page = browser.new_page()
    page.goto("http://127.0.0.1:8127/account")
    page.get_by_role("button", name="Create account").click()
    page.get_by_label("Email address").fill(secrets.token_hex(5) + "@example.invalid")
    page.get_by_label("Password", exact=True).fill(secrets.token_hex(16))
    page.get_by_role("button", name="Register").click()
    expect(page.get_by_role("heading", name="My workspace")).to_be_visible()
    page.goto("http://127.0.0.1:8127/inspect")
    for minutes, speed in [(60, 16), (1, 1)]:
        clip = Path(temp) / f"test-{minutes}.webm"
        subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-loglevel",
                "error",
                "-stream_loop",
                "-1",
                "-i",
                str(ROOT / "frontend/public/capping.webm"),
                "-c",
                "copy",
                "-t",
                str(minutes * 60),
                str(clip),
            ],
            check=True,
        )
        page.get_by_label("Choose video").set_input_files(clip)
        page.wait_for_function("() => document.querySelector('video').currentTime > .6")
        video = page.locator("video")
        assert abs(video.evaluate("v => v.duration") - minutes * 60) < 0.5
        video.evaluate("(v, s) => {v.playbackRate=s}", speed)
        page.wait_for_function(
            "()=>document.querySelector('video').ended",
            timeout=minutes * 90000 / speed + 30000,
        )
        with page.expect_download() as result:
            page.get_by_role("button", name="Download summary").click()
        text = result.value.path().read_text()
        count = int(re.search(r"of (\d+) comparisons", text)[1])
        assert count > minutes * 60 * 2 / speed
        assert str(clip) not in text and clip.name not in text
        print(
            minutes,
            speed,
            count,
            video.evaluate("v=>v.currentTime"),
            sep=",",
            flush=True,
        )
        page.get_by_role("button", name="Disconnect", exact=True).click()
    browser.close()
