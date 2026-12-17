"""Check each minute-length recording locally at three positions, using repeated public footage."""

import os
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
    page.set_default_timeout(12000)
    page.goto("http://127.0.0.1:8127/inspect")
    clip = Path(temp) / "test.webm"
    for minutes in range(1, 61):
        subprocess.run(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-y",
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
        video = page.locator("video")
        page.wait_for_function(
            "m=>Math.abs(document.querySelector('video').duration-m*60)<0.5",
            arg=minutes,
        )
        values = []
        for second in (0, minutes * 30, minutes * 60 - 4):
            if second:
                video.evaluate("(v,t)=>{v.currentTime=t}", second)
            page.wait_for_function(
                "t=>{const v=document.querySelector('video');return !v.seeking && v.currentTime>=t+.65}",
                arg=second,
            )
            expect(
                page.get_by_role("button", name="Capture decision", exact=True)
            ).to_be_enabled()
            values.append(page.get_by_test_id("signal").inner_text())
        page.get_by_role("button", name="Disconnect", exact=True).click()
        print(minutes, *values, sep=",", flush=True)
    browser.close()
