import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { register } from "./account";

test.beforeEach(async ({ page }) => {
  await register(page);
});

for (const width of [390, 1363]) {
  test("Assistant controls the desk at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 850 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const input = page.getByLabel("Message Venturo Assistant");
    const log = page.getByRole("log");
    async function send(q: string) {
      await input.fill(q);
      await input.press("Enter");
    }
    await page.goto("/inspect#assistant");
    await expect(input).toBeVisible();
    if (width > 900) await expect(input).toBeInViewport();
    await send("hi");
    await expect(log).toContainText("Hi!");
    await send(
      "Connect my CCTV and monitor the conveyor. Notify me by voice and email if movement stops for more than 10 seconds.",
    );
    await expect(page.getByLabel("HTTPS feed")).toBeVisible();
    await expect(log).toContainText("Draft saved");
    await expect(log).toContainText("Email unavailable");
    await expect(button("Confirm change")).toHaveCount(0);
    await send("https://www.youtube.com/watch?v=dummy");
    await expect(log).toContainText("Use an HTTPS gateway");
    await send("open https://plant.invalid/feed.m3u8");
    await expect(page.getByLabel("HTTPS feed")).toHaveValue(
      "https://plant.invalid/feed.m3u8",
    );
    await expect(log).not.toContainText("plant.invalid");
    await send("connect camera");
    await expect(button("Connect camera")).toBeVisible();
    await send("open recording");
    const clip = info.outputPath("quiet.webm");
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-i",
      "public/capping.webm",
      "-vf",
      "fps=12,scale=480:-2,loop=loop=72:size=1:start=72,setpts=N/12/TB",
      "-t",
      "12",
      "-an",
      "-c:v",
      "libvpx",
      "-deadline",
      "realtime",
      clip,
    ]);
    await send("Alert me if movement stops for 2 seconds");
    await page.getByLabel("Choose video").setInputFiles(clip);
    await expect(log).toContainText("2s after visible movement");
    await button("Confirm change").click();
    await expect(log).toContainText("Watching for low motion");
    await send("set threshold to 5%");
    await button("Cancel").click();
    await expect(page.locator("input[type=range]")).toHaveValue("18");
    await send("set threshold to 5%");
    await button("Confirm change").click();
    await expect(page.locator("input[type=range]")).toHaveValue("5");
    await send("capture decision");
    await expect(page.getByText("Decision log (1)")).toBeVisible();
    await send("enable voice alerts");
    await button("Confirm change").click();
    await send("remind me every 30 minutes to check the line");
    await button("Confirm change").click();
    await expect(button("Cancel reminder")).toBeVisible();
    await send("cancel reminder");
    await expect(button("Cancel reminder")).toHaveCount(0);
    await expect(
      page.getByText(/Low motion at .*Check the feed/),
    ).toBeVisible();
    await send("explain this incident");
    await expect(log).toContainText("frozen image");
    await send("show incidents");
    const first = page.locator(".va-body article").first();
    await expect(first).toContainText("Low motion");
    await first.getByRole("button").click();
    await expect(first).toContainText("Acknowledged");
    await button("Chat").click();
    for (const cmd of [
      "export CSV",
      "export JSON",
      "generate summary",
      "export shift report",
    ]) {
      const promise = page.waitForEvent("download", { timeout: 5000 });
      await send(cmd);
      const file = await promise;
      expect(await file.failure()).toBeNull();
      expect(file.suggestedFilename()).toMatch(/venturo/i);
    }
    await page.emulateMedia({ media: "print" });
    await expect(
      page.getByText("Venturo Tech · Inspection record"),
    ).toBeVisible();
    await expect(page.locator(".va-print pre")).toContainText("Low motion");
    await expect(page.getByRole("log")).toBeHidden();
    const pdf = await page.pdf();
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    await page.emulateMedia({ media: "screen" });
    await send("stop monitoring");
    await button("Confirm change").click();
    await expect(button("Browse files")).toBeVisible();
    await expect(button("Stop watch")).toHaveCount(0);
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}
test("NVIDIA suggestions need approval and context stays in this tab", async ({
  page,
}) => {
  const seen: unknown[][] = [];
  await page.route("**/api/work/session", (r) =>
    r.fulfill({
      json: {
        id: 31,
        email: "test@example.invalid",
        role: "operator",
        nim: true,
        voice: false,
      },
    }),
  );
  await page.route("**/api/work/assist", (r) => {
    seen.push(r.request().postDataJSON().context);
    return r.fulfill({
      json: { model: "test", answer: "Verify the gateway.", tool: "gateway" },
    });
  });
  await page.goto("/inspect");
  const input = page.getByLabel("Message Venturo Assistant");
  const send = page.getByRole("button", { name: "Ask NVIDIA", exact: true });
  const field = page.getByLabel("HTTPS feed");
  await input.fill("Please help me set up the gateway.");
  await send.click();
  await expect(page.getByRole("log")).toContainText("NVIDIA suggests gateway");
  await expect(field).toHaveCount(0);
  await page.getByRole("button", { name: "Confirm change" }).click();
  await expect(field).toBeVisible();
  await input.fill("What should I check?");
  await send.click();
  await expect(
    page.getByRole("button", { name: "Confirm change" }),
  ).toBeVisible();
  expect(seen[0]).toHaveLength(0);
  expect(seen[1]).toHaveLength(1);
  await page.getByRole("button", { name: "Clear chat" }).click();
  await input.fill("Do not connect the gateway");
  await send.click();
  await expect(page.getByRole("log")).toContainText("Verify the gateway.");
  expect(seen[2]).toHaveLength(0);
  await expect(
    page.getByRole("button", { name: "Confirm change" }),
  ).toHaveCount(0);
});
test("A reminder fires in the current tab and can be cancelled", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/inspect");
  const input = page.getByLabel("Message Venturo Assistant");
  await input.fill("remind me every 2 minutes to check the gauge");
  await input.press("Enter");
  await page.getByRole("button", { name: "Confirm change" }).click();
  await page.clock.fastForward(121000);
  await expect(
    page.getByText("Reminder · check the gauge", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel reminder" }).click();
  await page.clock.fastForward(121000);
  await expect(
    page.getByText("Reminder · check the gauge", { exact: false }),
  ).toHaveCount(0);
});
test("Speech draft needs review before a tool can run", async ({ page }) => {
  await page.route("**/api/work/session", (r) =>
    r.fulfill({
      json: {
        id: 31,
        email: "test@example.invalid",
        role: "operator",
        nim: true,
        voice: true,
        dictation: true,
      },
    }),
  );
  await page.route("**/api/work/dictation", (r) =>
    r.fulfill({ json: { token: "local-test" } }),
  );
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () =>
          new AudioContext().createMediaStreamDestination().stream,
        enumerateDevices: async () => [],
      },
    });
  });
  await page.routeWebSocket("wss://streaming.assemblyai.com/**", (ws) => {
    ws.send(JSON.stringify({ type: "Begin" }));
    ws.onMessage((msg) => {
      if (typeof msg !== "string")
        ws.send(
          JSON.stringify({
            type: "Turn",
            transcript: "connect camera",
            end_of_turn: true,
          }),
        );
    });
  });
  await page.goto("/inspect");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Dictate with AssemblyAI" }).click();
  const input = page.getByLabel("Message Venturo Assistant");
  await expect(input).toHaveValue("connect camera", { timeout: 6000 });
  const connect = page.getByRole("button", {
    name: "Connect camera",
    exact: true,
  });
  await expect(connect).toHaveCount(0);
  await input.press("Enter");
  await expect(connect).toBeVisible();
});

test("Meko access help follows the session without spending a viewer credit", async ({
  page,
}) => {
  const requests: string[] = [];
  let role = "viewer";
  await page.route("**/api/work/session", (r) =>
    r.fulfill({
      json: {
        id: 91,
        role,
        email: "person@example.invalid",
        nim: true,
        voice: false,
      },
    }),
  );
  await page.route("**/api/work/credits", (r) =>
    r.fulfill({
      json: {
        daily: 4,
        allowance: 5,
        extra: 0,
        seconds: 0,
        reset_in: 3600,
        reset: new Date(Date.now() + 3600000).toISOString(),
        history: [],
        can_request: false,
      },
    }),
  );
  await page.route("**/assist", (r) => {
    requests.push(r.request().url());
    return r.fulfill({
      json: { answer: "unexpected provider request", model: "fixture" },
    });
  });
  await page.goto("/inspect#assistant");
  const input = page.getByLabel("Message Venturo Assistant");
  const log = page.getByRole("log");
  await input.fill(
    "How do I review an inspection in Meko with my current viewer role? Answer in two short sentences.",
  );
  await page.getByRole("button", { name: "Ask NVIDIA · use 1 credit" }).click();
  await expect(log).toContainText("You’re a viewer");
  await expect(log).toContainText("Ask your administrator");
  await expect(page.getByLabel("AI trial credits")).toContainText("4 / 5");
  await input.fill("Can I get operator access?");
  await input.press("Enter");
  await expect(log.getByText(/You’re a viewer/)).toHaveCount(2);
  role = "operator";
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Ask NVIDIA", exact: true }),
  ).toBeVisible();
  await input.fill("How do I use Meko?");
  await input.press("Enter");
  await expect(log).toContainText("choose Review selected decision");
  expect(requests).toEqual([]);
});
