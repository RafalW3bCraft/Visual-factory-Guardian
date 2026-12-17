"""Exercise localhost only with an isolated Postgres database and throwaway identities."""

import os
import secrets

from playwright.sync_api import expect, sync_playwright

base = "http://127.0.0.1:8127"
email = secrets.token_hex(5) + "@example.invalid"
password = secrets.token_hex(20)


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
    user = browser.new_page(viewport={"width": 375, "height": 812})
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
    user.get_by_label("Ask for setup help").fill("connect camera")
    user.get_by_role("button", name="Guide me locally").click()
    expect(user.get_by_role("button", name="Connect camera")).to_be_visible()
    user.get_by_role("button", name="Play factory sample").click()
    user.wait_for_function("()=>document.querySelector('video').currentTime>4")
    user.get_by_role("button", name="Auto-calibrate").click()
    expect(user.get_by_text("Set change threshold to", exact=False)).to_be_visible()
    user.get_by_role("button", name="Save observation").click()
    expect(user.get_by_text("Saved ·", exact=False)).to_be_visible()
    user.locator("input[type=range]").fill("1")
    user.get_by_label("Save flagged measurements", exact=False).check()
    expect(user.get_by_text("Saved · Scene change", exact=False)).to_be_visible(
        timeout=10000
    )
    user.get_by_role("link", name="Workspace", exact=True).click()
    expect(user.get_by_text("2 saved ·", exact=False)).to_be_visible()
    with user.expect_download() as result:
        user.get_by_role("button", name="Download history").click()
    assert "Scene change" in result.value.path().read_text()
    print(
        "PASS guided setup, calibration, personal history, automatic flags, report",
        flush=True,
    )
    user.get_by_role("button", name="Sign out", exact=True).click()
    expect(user.get_by_role("button", name="Sign in", exact=True)).to_be_visible()
    browser.close()
