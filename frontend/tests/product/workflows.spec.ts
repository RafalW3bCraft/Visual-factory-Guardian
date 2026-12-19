import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { register } from "./account";
for (const width of [320, 390, 768, 1440]) {
  test("Production navigation and accessibility " + width, async ({ page }) => {
    const issues: string[] = [];
    page.on("pageerror", (e) => issues.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) issues.push(r.url());
    });
    await page.setViewportSize({ width, height: 840 });
    for (const path of ["/", "/dashboard", "/inspect", "/account", "/admin"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/account(\?|$)/);
      await expect(page.getByLabel("Message Venturo Assistant")).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Browse files" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Sign in" }),
      ).toBeVisible();
    }
    // Exercise navigation and accessibility on the actual signed-in pages too.
    for (const path of ["/account", "/", "/dashboard", "/inspect"]) {
      if (path === "/") await register(page);
      await page.goto(path);
      await expect(page.getByRole("heading").first()).toBeVisible();
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(
        page.getByText(/demo mode|play factory sample|simulation/i),
      ).toHaveCount(0);
      if (width < 801) {
        const menu = page.getByRole("button", { name: "Menu", exact: true });
        await menu.click();
        await expect(page.getByRole("navigation")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(menu).toBeFocused();
        await expect(page.getByRole("navigation")).toBeHidden();
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        path,
      ).toBe(true);
      if (width === 390 || width === 1440) {
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze();
        expect(
          results.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          path,
        ).toEqual([]);
      }
    }
    expect(issues).toEqual([]);
  });
}
test("Overview recovers after failure and never invents history", async ({
  page,
}) => {
  await register(page);
  await page.route("**/api/work/events", (r) => r.abort(), { times: 1 });
  await page.goto("/#/demo");
  await expect(page.getByRole("alert")).toContainText("unavailable");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText(/No observations yet/)).toBeVisible();
  await page.getByRole("link", { name: "Network CCTV" }).click();
  await expect(page.getByLabel("HTTPS feed")).toBeVisible();
  await page.getByRole("button", { name: "Camera", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Connect camera" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Recording" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Browse files" }).click();
  await (await chooser).setFiles("public/capping.webm");
  await page.getByRole("button", { name: "Capture decision" }).click();
  await expect(page.getByText("Decision log (1)")).toBeVisible();
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Capture decision" }),
  ).toBeDisabled();
});

test("A sign-in is required before assistant access and logout closes other tabs", async ({
  page,
  context,
}) => {
  await page.goto("/inspect#assistant");
  await expect(page).toHaveURL(/\/account\?next=inspect#assistant$/);
  await page.getByRole("button", { name: "Create account" }).click();
  const email = crypto.randomUUID() + "@example.invalid";
  const password = crypto.randomUUID();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page).toHaveURL(/\/inspect#assistant$/);
  const assistant = page.getByLabel("Message Venturo Assistant");
  await expect(assistant).toBeVisible();
  const account = await context.newPage();
  await account.goto("/account");
  await account.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/account\?/);
  await expect(assistant).toHaveCount(0);
  await page.goto("/inspect?source=gateway");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("HTTPS feed")).toBeVisible();
});

test("A failed identity check never mounts the desk", async ({ page }) => {
  await register(page);
  await page.route("**/api/work/session", (r) => r.abort());
  await page.goto("/inspect");
  await expect(page.getByRole("alert")).toContainText("Could not verify");
  await expect(page.getByLabel("Message Venturo Assistant")).toHaveCount(0);
  await page.unroute("**/api/work/session");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByLabel("Message Venturo Assistant")).toBeVisible();
});

test("A failed workspace session lookup offers a retry", async ({ page }) => {
  await register(page);
  await page.route("**/api/work/session", (r) => r.abort(), { times: 1 });
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Workspace unavailable");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(
    page.getByRole("heading", { name: "My workspace" }),
  ).toBeVisible();
});
