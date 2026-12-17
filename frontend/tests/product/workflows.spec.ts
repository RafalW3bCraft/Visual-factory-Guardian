import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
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
      await expect(page.getByRole("heading").first()).toBeVisible();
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
  await page.route("**/api/work/session", (r) => r.abort(), { times: 1 });
  await page.goto("/#/demo");
  await expect(page.getByRole("alert")).toContainText("unavailable");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText(/Sign in to save/)).toBeVisible();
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
