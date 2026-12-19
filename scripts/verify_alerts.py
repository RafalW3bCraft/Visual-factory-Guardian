"""Loopback Chromium alert tests with a disposable Postgres and simulated provider responses."""

import base64
import io
import os
import re
import secrets
import socket
import sys
import threading
import time
import wave
from pathlib import Path
from unittest.mock import patch

import httpx
import uvicorn
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
recipient = "operator-" + secrets.token_hex(4) + "@example.invalid"
outbox, speech, questions = [], [], []
offline = False


def reply(url, *, json, **kwargs):
    req = httpx.Request("POST", url)
    if url == "https://api.resend.com/emails":
        assert json["to"] == [recipient]
        outbox.append(json)
        return httpx.Response(200, request=req, json={"id": "test"})
    if url == "https://tts.us.assemblyai.com/v1/speech":
        speech.append(json)
        if offline:
            return httpx.Response(503, request=req)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wav:
            wav.setparams((1, 2, 16000, 0, "NONE", "NONE"))
            wav.writeframes(bytes(16000))
        return httpx.Response(200, request=req, content=buf.getvalue())
    assert url == "https://integrate.api.nvidia.com/v1/chat/completions"
    questions.append(json["messages"][-1]["content"])
    return httpx.Response(
        200,
        request=req,
        json={"choices": [{"message": {"content": "Review the camera angle."}}]},
    )


def exercise(browser, base):
    global offline
    page = browser.new_page(viewport={"width": 390, "height": 844})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(9000)
    page.add_init_script(
        """Object.defineProperty(window,'speechSynthesis',{value:undefined})"""
    )

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    def shows(text):
        expect(page.get_by_text(text, exact=False).first).to_be_visible(timeout=9000)

    def help_with(question):
        page.get_by_label("Message Venturo Assistant").fill(question)
        click("Run locally")

    page.goto(base + "/account")
    click("Create account")
    password = secrets.token_urlsafe(24)
    page.get_by_label("Email address").fill(recipient)
    page.get_by_label("Password", exact=True).fill(password)
    click("Register")
    expect(page.get_by_role("heading", name="My workspace")).to_be_visible()
    page.goto(base + "/inspect?source=gateway")
    feed = page.get_by_label("HTTPS feed")
    feed.fill("rtsp://plant.example.invalid/line")
    click("Connect CCTV")
    expect(page.get_by_role("alert")).to_be_visible()
    help_with("connect camera")
    expect(page.get_by_role("button", name="Connect camera")).to_be_visible()
    expect(page.get_by_role("alert")).to_have_count(0)
    click("Network CCTV")
    feed.fill("https://fixture:dummy@plant.example.invalid/stream.m3u8")
    click("Connect CCTV")
    expect(page.get_by_role("alert")).to_be_visible()
    expect(feed).to_have_value("")
    feed.fill("https://plant.example.invalid/stream.m3u8")
    expect(page.get_by_role("alert")).to_have_count(0)
    click("Recording")
    page.get_by_label("Choose video").set_input_files(
        ROOT / "frontend/public/capping.webm"
    )
    page.locator("input[type=range]").fill("100")
    click("Alerts")
    click("Test voice")
    shows("Built-in voice · within threshold")
    page.get_by_label("Voice alerts", exact=False).check()
    page.locator("input[type=range]").fill("1")
    shows("Built-in voice · scene change")
    page.get_by_label("Voice alerts", exact=False).uncheck()
    shows("Voice alerts off.")
    assert not speech
    click("Disconnect")
    print(
        "PASS rejected URL cleanup, guided recovery and local voice without a system speech engine",
        flush=True,
    )
    page.goto(base + "/account")
    click("Send verification code")
    shows("Check your inbox")
    code = re.search(r"\b\d{8}\b", outbox[0]["text"])[0]
    page.get_by_label("Verification code").fill(code)
    click("Verify email")
    click("Enable email")
    shows("Alerts enabled")
    page.goto(base + "/inspect")
    click("Recording")
    page.get_by_label("Choose video").set_input_files(
        ROOT / "frontend/public/capping.webm"
    )
    click("Alerts")
    expect(page.get_by_role("button", name="Save observation")).to_be_enabled()
    click("Chat")
    expect(page.get_by_role("button", name="Ask NVIDIA", exact=True)).to_have_count(0)
    expect(page.get_by_role("button", name="Ask NVIDIA · use 1 credit")).to_be_visible()
    page.locator("input[type=range]").fill("1")
    click("Alerts")
    page.get_by_label("Save flagged measurements", exact=False).check()
    shows("Notification: accepted")
    assert len(outbox) == 2 and "Scene change" in outbox[1]["text"]
    # The next frame may already be clear. Only a flagged save tests cooldown.
    page.wait_for_function(
        """() => {
          const signal = document.querySelector('[data-testid="signal"]')
          const save = [...document.querySelectorAll('button')].find(
            b => b.textContent.trim() === 'Save observation')
          if (!save || save.disabled || signal?.textContent !== 'scene change') return false
          save.click()
          return true
        }"""
    )
    shows("Notification: cooldown")
    assert len(outbox) == 2
    print(
        "PASS registered recipient, verification, opt-in, automatic notification, cooldown and viewer limits",
        flush=True,
    )
    page.goto(base + "/inspect")
    page.get_by_label("Message Venturo Assistant").fill("hi")
    click("Run locally")
    shows("Hi! I can open a recording")
    assert not questions
    page.get_by_label("Message Venturo Assistant").fill("hi")
    click("Ask NVIDIA · use 1 credit")
    shows("Review the camera angle.")
    shows("4 / 5")
    page.get_by_label("Message Venturo Assistant").fill("hi")
    click("Ask NVIDIA · active minute")
    expect(
        page.get_by_role("button", name="Ask NVIDIA · active minute")
    ).to_be_enabled()
    assert questions == ["hi", "hi"]
    questions.clear()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.get_by_text("Request extra credits", exact=True).click()
    page.get_by_label("Credits requested", exact=False).fill("12")
    click("Send request")
    shows("12 credits · pending")
    admin = browser.new_page()
    admin.goto(base + "/admin")
    admin.get_by_label("Email address").fill(os.environ["VENTURO_ADMIN_EMAIL"])
    admin.get_by_label("Password", exact=True).fill(
        os.environ["VENTURO_ADMIN_PASSWORD"]
    )
    admin.get_by_role("button", name="Sign in", exact=True).click()
    admin.once("dialog", lambda dialog: dialog.accept())
    admin.get_by_role("button", name="Approve", exact=True).click()
    expect(admin.get_by_text("No pending credit requests.")).to_be_visible()
    page.goto(base + "/account")
    shows("12 credits · approved")
    shows("4 / 5")
    expect(page.locator(".credit-totals b").nth(1)).to_have_text("12")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print(
        "PASS mobile viewer trial, follow-up, credit request, admin approval, preserved balance",
        flush=True,
    )
    admin.get_by_label("Role for " + recipient).select_option("operator")
    row = admin.locator(".vt-row").filter(
        has=admin.get_by_label("Role for " + recipient)
    )
    apply = row.get_by_role("button", name="Apply access")
    apply.click()
    expect(admin.get_by_text("Updated access for " + recipient)).to_be_visible()
    page.goto(base + "/account")
    page.get_by_label("Email address").fill(recipient)
    page.get_by_label("Password", exact=True).fill(password)
    click("Sign in")
    click("Disable email")
    shows("Alerts off")
    page.goto(base + "/inspect")
    click("Recording")
    page.get_by_label("Choose video").set_input_files(
        ROOT / "frontend/public/capping.webm"
    )
    click("Alerts")
    click("Test voice")
    shows("AssemblyAI voice")
    offline = True
    click("Alerts")
    click("Test voice")
    shows("Built-in voice")
    assert len(speech) == 2 and all(recipient not in str(item) for item in speech)
    click("Chat")
    helpbox = page.get_by_label("Message Venturo Assistant")
    helpbox.fill("What should I check?")
    click("Ask NVIDIA")
    shows("Text only")
    assert isinstance(questions[0], str)
    page.get_by_label("Include one JPEG", exact=False).check()
    click("Ask NVIDIA")
    shows("One frame")
    assert len(questions) == 2
    image = questions[-1][1]["image_url"]["url"]
    assert image.startswith("data:image/jpeg;base64,") and base64.b64decode(
        image.split(",")[1]
    ).startswith(b"\xff\xd8")
    page.locator("input[type=range]").fill("1")
    click("Alerts")
    with page.expect_response("**/api/work/assist") as review:
        page.get_by_label("Send a JPEG", exact=False).check()
    assert review.value.status == 200
    # A prior image request must not suppress the newly enabled dashboard alert.
    click("Alerts")
    page.get_by_label("Save flagged measurements", exact=False).check()
    shows("Notification: dashboard")
    click("Chat")
    page.wait_for_function("() => document.body.innerText.includes('One frame')")
    assert len(questions) == 3 and len(outbox) == 2
    click("Disconnect")
    click("Recording")
    page.get_by_label("Choose video").set_input_files(
        ROOT / "frontend/public/capping.webm"
    )
    click("Alerts")
    expect(page.get_by_label("Send a JPEG", exact=False)).not_to_be_checked()
    click("Chat")
    expect(page.get_by_label("Include one JPEG", exact=False)).not_to_be_checked()
    print(
        "PASS operator voice, outage fallback, text, single JPEG, automatic JPEG, source consent reset and mail opt-out",
        flush=True,
    )
    admin.get_by_label("Status for " + recipient).select_option("no")
    apply.click()
    expect(row.get_by_text("Verified · Suspended", exact=False)).to_be_visible()
    page.reload()
    page.wait_for_url("**/account?next=inspect")
    expect(page.get_by_role("heading", name="Sign in")).to_be_visible()
    page.goto(base + "/account")
    page.get_by_label("Email address").fill(recipient)
    page.get_by_label("Password", exact=True).fill(password)
    click("Sign in")
    shows("Sign-in failed")
    assert not errors, errors
    print("PASS suspension ends access and blocks login", flush=True)


def main():
    from urllib.parse import urlparse

    db = os.environ["TEST_DATABASE_URL"]
    if urlparse(db).hostname != "127.0.0.1":
        raise RuntimeError("Use a disposable loopback test instance")
    env = {
        "DATABASE_URL": db,
        "VENTURO_ADMIN_EMAIL": "admin@example.invalid",
        "VENTURO_ADMIN_PASSWORD": secrets.token_urlsafe(32),
        "NVIDIA_API_KEY": "fixture",
        "VENTURO_DAILY_CREDITS": "5",
        "VENTURO_TRIAL_CALLS_PER_DAY": "120",
        "RESEND_API_KEY": "fixture",
        "VENTURO_MAIL_FROM": "alerts@example.invalid",
        "ASSEMBLYAI_API_KEY": "fixture",
        "VENTURO_PROVIDER_CHECK": "",
        "MEKO_API_KEY": "",
    }
    with (
        socket.socket() as sock,
        patch.dict(os.environ, env),
        patch("httpx.post", reply),
    ):
        sock.bind(("127.0.0.1", 0))
        base = "http://127.0.0.1:" + str(sock.getsockname()[1])
        os.environ.pop("VENTURO_ORIGIN", None)
        from backend.api.hosted import app

        server = uvicorn.Server(
            uvicorn.Config(app, access_log=False, log_level="warning")
        )
        thread = threading.Thread(
            target=server.run, kwargs={"sockets": [sock]}, daemon=True
        )
        thread.start()
        try:
            for _ in range(150):
                if server.started:
                    break
                time.sleep(0.05)
            assert server.started
            with sync_playwright() as p:
                browser = p.chromium.launch(
                    executable_path=os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE")
                )
                exercise(browser, base)
                browser.close()
        finally:
            server.should_exit = True
            thread.join(timeout=6)


if __name__ == "__main__":
    main()
