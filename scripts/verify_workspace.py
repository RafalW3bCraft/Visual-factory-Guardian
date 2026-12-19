"""Exercise localhost only with an isolated Postgres database and throwaway identities."""

import os
import secrets
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = "http://127.0.0.1:8127"
email = secrets.token_hex(5) + "@example.invalid"
password = secrets.token_hex(20)
clip = Path(__file__).resolve().parents[1] / "frontend/public/capping.webm"


def sign_in(page, user, secret, register=False):
    page.goto(base + ("/account" if user == email else "/admin"))
    if register:
        page.get_by_role("button", name="Create account").click()
    page.get_by_label("Email address").fill(user)
    page.get_by_label("Password", exact=True).fill(secret)
    page.get_by_role(
        "button", name="Register" if register else "Sign in", exact=True
    ).click()
    expect(page.get_by_role("button", name="Sign out", exact=True)).to_be_visible()


with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE", "/usr/bin/chromium")
    )
    user = browser.new_context(viewport={"width": 375, "height": 812}).new_page()
    admin = browser.new_page(viewport={"width": 1280, "height": 850})
    user.set_default_timeout(6500)
    admin.set_default_timeout(6500)
    user.goto(base + "/account")
    expect(user.get_by_role("button", name="Create account")).to_be_visible()
    user.screenshot(path="/tmp/vt-login.png", full_page=True)
    sign_in(user, email, password, True)
    expect(user.get_by_text("My workspace")).to_be_visible()
    user.screenshot(path="/tmp/vt-mobile.png", full_page=True)
    assert user.evaluate("document.documentElement.scrollWidth<=innerWidth")
    sign_in(
        admin, os.environ["VENTURO_ADMIN_EMAIL"], os.environ["VENTURO_ADMIN_PASSWORD"]
    )
    admin.get_by_label("Role for " + email).select_option("operator")
    admin.get_by_role("button", name="Apply access").click()
    expect(admin.get_by_text("Updated access for " + email)).to_be_visible()
    user.reload()
    expect(user.get_by_role("button", name="Sign in", exact=True)).to_be_visible()
    sign_in(user, email, password)
    expect(user.get_by_text("OPERATOR / " + email)).to_be_visible()
    print(
        "PASS register, sessions, admin promotion, revocation, login, mobile layout",
        flush=True,
    )
    user.get_by_role("link", name="Network CCTV").click()
    expect(user.get_by_label("HTTPS feed")).to_be_visible()
    user.get_by_label("Inspection area").select_option("centre")
    user.locator("input[type=range]").fill("31")
    user.get_by_label("HTTPS feed").fill("https://factory.invalid/test.m3u8")
    user.get_by_label("Preset name").fill("Station 2")
    with user.expect_request("**/api/work/presets") as save:
        user.get_by_role("button", name="Save preset").click()
    assert "factory.invalid" not in (save.value.post_data or "")
    expect(user.get_by_text("Preset saved.")).to_be_visible()
    user.goto(base + "/inspect")
    user.get_by_label("Saved presets").select_option(index=1)
    user.get_by_role("button", name="Apply preset").click()
    expect(user.get_by_label("HTTPS feed")).to_have_value("")
    expect(user.get_by_label("Inspection area")).to_have_value("centre")
    expect(user.locator("input[type=range]")).to_have_value("31")
    user.get_by_label("Inspection area").select_option("full")
    print("PASS private CCTV preset, fresh page, no address persisted", flush=True)
    user.get_by_label("Message Venturo Assistant").fill("connect camera")
    user.get_by_role("button", name="Run locally").click()
    expect(user.get_by_role("button", name="Connect camera")).to_be_visible()
    user.get_by_role("button", name="Recording", exact=True).click()
    user.get_by_label("Choose video").set_input_files(clip)
    user.wait_for_function("()=>document.querySelector('video').currentTime>4")
    question = user.get_by_label("Message Venturo Assistant")
    question.fill("How do I disconnect?")
    question.press("Enter")
    expect(user.get_by_role("button", name="Disconnect", exact=True)).to_be_visible()
    question.fill("set threshold to 25%")
    question.press("Enter")
    expect(user.locator("input[type=range]")).to_have_value("31")
    user.get_by_role("button", name="Confirm change").click()
    expect(user.locator("input[type=range]")).to_have_value("25")
    with user.expect_download() as summary:
        user.get_by_role("button", name="Download summary").click()
    assert "comparisons flagged" in summary.value.path().read_text()
    user.get_by_role("button", name="Alerts", exact=True).click()
    user.get_by_role("button", name="Auto-calibrate").click()
    expect(user.get_by_text("using the 90th percentile", exact=False)).to_be_visible()
    user.get_by_role("button", name="Alerts", exact=True).click()
    user.get_by_role("button", name="Save observation").click()
    expect(user.get_by_text("Saved ·", exact=False)).to_be_visible()
    user.locator("input[type=range]").fill("1")
    user.get_by_label("Save flagged measurements", exact=False).check()
    expect(user.get_by_text("Saved · Scene change", exact=False)).to_be_visible(
        timeout=10000
    )
    user.get_by_role("button", name="Menu", exact=True).click()
    user.get_by_role("link", name="Workspace", exact=True).click()
    expect(user.get_by_text("2 saved ·", exact=False)).to_be_visible()
    with user.expect_download() as result:
        user.get_by_role("button", name="Download history").click()
    assert "Scene change" in result.value.path().read_text()
    print(
        "PASS guided setup, calibration, personal history, automatic flags, report",
        flush=True,
    )
    user.goto(base + "/dashboard")
    expect(user.get_by_text("2 saved ·", exact=False)).to_be_visible()
    expect(user.locator(".overview-history article")).to_have_count(2)
    user.get_by_role("link", name="Manage history and alerts", exact=False).click()
    user.once("dialog", lambda d: d.accept())
    user.get_by_role("button", name="Clear history").click()
    expect(user.get_by_text("Saved observations deleted.")).to_be_visible()
    replacement = secrets.token_hex(20)
    user.get_by_label("Current password").fill(password)
    user.get_by_label("New password", exact=True).fill(replacement)
    user.get_by_label("Repeat password").fill(replacement)
    user.get_by_role("button", name="Update password").click()
    expect(user.get_by_text("Password changed.", exact=False)).to_be_visible()
    desk = user.context.new_page()
    desk.goto(base + "/inspect")
    desk.get_by_label("Choose video").set_input_files(clip)
    desk.get_by_role("button", name="Alerts", exact=True).click()
    expect(desk.get_by_role("button", name="Save observation")).to_be_enabled()
    user.get_by_role("button", name="Sign out", exact=True).click()
    desk.wait_for_url("**/account?next=inspect")
    expect(desk.get_by_role("heading", name="Sign in")).to_be_visible()
    expect(desk.get_by_role("button", name="Browse files")).to_have_count(0)
    print(
        "PASS history deletion, password rotation and cross-tab stop on logout",
        flush=True,
    )
    expect(user.get_by_role("button", name="Sign in", exact=True)).to_be_visible()
    browser.close()
