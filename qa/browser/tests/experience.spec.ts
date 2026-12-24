import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { analyzeBrainCenterPixels, attachErrorCollectors, decodePng, saveScreenshot, updateMetricsStore, waitForBrainStageReady } from "./helpers";

test("four chapters, hardware-rendered engraving, adjustable comparison, atlas and preset", async ({ page }) => {
  const errors = attachErrorCollectors(page);
  const external: string[] = [];
  page.on("request", req => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).hostname !== "127.0.0.1") external.push(req.url());
  });
  await page.goto("/");
  await expect(page.locator("main > section")).toHaveCount(4);
  const canvas = page.locator("[data-stage] canvas");
  await expect(canvas).toBeVisible();
  const renderer = await canvas.evaluate(el => {
    const gl = (el as HTMLCanvasElement).getContext("webgl2")!;
    return gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")!.UNMASKED_RENDERER_WEBGL);
  });
  expect(renderer).not.toMatch(/SwiftShader|llvmpipe|Basic Render Driver/i);
  if (process.env.CORTEX_EXPECT_GPU) expect(renderer).toContain(process.env.CORTEX_EXPECT_GPU);
  updateMetricsStore({ landingRenderer: renderer });
  await page.waitForTimeout(1500);
  await saveScreenshot(page, "home.png");
  const before = await canvas.screenshot();
  await page.getByRole("button", { name: "Rotate brain right" }).click();
  await page.waitForTimeout(700);
  expect(before.equals(await canvas.screenshot())).toBe(false);
  await page.getByRole("link", { name: "How it works" }).click();
  const divider = page.getByRole("slider", { name: "Reveal design A" });
  await expect(divider).toBeInViewport();
  await divider.fill("81");
  await expect(divider).toHaveValue("81");
  await page.locator("#atlas").scrollIntoViewIfNeeded();
  await expect(page.locator("#atlas canvas")).toBeVisible();
  await page.getByRole("button", { name: "Parietal" }).click();
  await expect(page.getByText("Superior parietal lobule")).toBeVisible();
  await page.getByRole("link", {name:"Travel", exact: true}).click();
  await waitForBrainStageReady(page);
  await expect(page.getByRole("heading", { name: "Solo in the Alps" })).toBeVisible();
  await page.getByRole("link", { name: "CortexLab" }).click();
  await expect(page.getByRole("heading", {level:1})).toContainText("Which one");
  expect(external).toEqual([]);
  expect(errors.pageErrors).toEqual([]);
  expect(errors.consoleErrors).toEqual([]);
});

test("studio report, surface PNG, inspector, themes and fullscreen", async ({ page }) => {
  await page.goto("/studio");
  const { stage } = await waitForBrainStageReady(page);
  await expect(page.getByText("Local model")).toBeVisible();
  await saveScreenshot(page,"studio.png");
  const report = page.waitForEvent("download");
  await page.getByRole("button",{name:"Export comparison JSON"}).click();
  const json = JSON.parse((await import("node:fs")).readFileSync(await (await report).path(),"utf8"));
  expect(json.design_a.regions).toHaveLength(148);
  expect(json.visual_similarity).toBeGreaterThan(0);
  const surface = page.waitForEvent("download");
  await page.getByRole("button",{name:"Save surface PNG"}).click();
  const png = decodePng((await import("node:fs")).readFileSync(await (await surface).path()));
  expect(png.width).toBeGreaterThan(400);
  expect(png.rgba.some(v=>v>0)).toBeTruthy();
  await page.getByRole("button",{name:"Expand viewport"}).click();
  await page.getByRole("button",{name:"Exit fullscreen"}).click();
  await expect(stage).toBeVisible();
  await page.getByRole("button",{name:"Light theme"}).click();
  await expect(page.getByRole("button",{name:"Dark theme"})).toBeVisible();
  await saveScreenshot(page,"studio-light.png");
  const library = page.getByRole("button", {name:"Toggle experiment library"});
  await library.click();
  await expect(library).toHaveAttribute("aria-expanded","false");
  await library.click();
  await page.getByRole("button", {name:"Analysis",exact:true}).click();
  await expect(page.getByText("Study hypothesis")).toBeVisible();
});

test("mobile chapters, motion control and upload deep link", async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({ reducedMotion:"reduce" });
  await page.goto("/");
  const motion = page.getByRole("button", {name:/^Motion (on|off)$/});
  await expect(motion).toHaveAttribute("aria-pressed","false");
  await expect(page.locator("canvas")).toBeVisible();
  await saveScreenshot(page,"home-mobile.png");
  await motion.click();
  await expect(motion).toHaveAttribute("aria-pressed","true");
  await motion.click();
  for (const chapter of await page.locator("main > section").all()) {
    await chapter.scrollIntoViewIfNeeded();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await page.getByRole("link",{name:"Upload your own"}).click();
  await expect(page.getByRole("dialog",{name:/Compare a design pair/})).toBeVisible();
});

test("recover a lost GPU context and preserve motion settings across pages", async ({ page }) => {
  await page.goto("/");
  const motion = page.getByRole("button", { name: "Motion on", exact: true });
  await motion.click();
  await page.getByRole("link", { name: "Open studio" }).click();
  const { canvas } = await waitForBrainStageReady(page);
  await expect(page.getByRole("button", { name: "Motion: Reduced" })).toBeVisible();
  const extension = await canvas.evaluateHandle(el =>
    (el as HTMLCanvasElement).getContext("webgl2")!.getExtension("WEBGL_lose_context")!);
  await extension.evaluate(ext => ext.loseContext());
  const alert = page.getByText(/WebGL context lost/);
  await expect(alert).toBeVisible();
  await extension.evaluate(ext => ext.restoreContext());
  await expect(alert).toBeHidden();
  await expect.poll(async () => analyzeBrainCenterPixels(decodePng(await canvas.screenshot())).nonBgRatio)
    .toBeGreaterThan(0.12);
});

test("no WebGL fallback keeps the site and measurements usable", async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, ...args: any[]) {
      if (args[0].startsWith("webgl")) return null;
      return Reflect.apply(get, this, args);
    } as typeof get;
  });
  await page.goto("/");
  await expect(page.locator("[data-stage] img").first()).toBeVisible();
  await page.getByRole("link",{name:"Open studio"}).click();
  await expect(page.getByText("3D WebGL viewport unavailable")).toBeVisible();
  await expect(page.getByRole("rowheader",{name:"Visual similarity"})).toBeVisible();
});

for (const path of ["/", "/studio"]) {
  test("WCAG automated checks " + path, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await expect(page.locator("canvas")).toBeVisible();
    const report = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
    expect(report.violations.map(v=>[v.id, v.nodes.slice(0,5).map(n=>[n.target,n.failureSummary])])).toEqual([]);
  });
}
