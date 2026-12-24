import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  REPO_ROOT,
  analyzeBrainCenterPixels,
  attachErrorCollectors,
  decodePng,
  saveScreenshot,
  updateMetricsStore,
  waitForBrainStageReady,
} from "./helpers";

test.describe("Local API", () => {
  test("online health, validation guard, synthetic /compare upload, /chat, and /explain @online", async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page, { allowOfflineApiHealth: false });

    const healthRespPromise = page.waitForResponse(
      (res) => res.url().includes("/api/cortex/health") && res.status() === 200,
    );
    await page.goto("/studio", { waitUntil: "domcontentloaded" });
    await healthRespPromise;
    await waitForBrainStageReady(page);

    await expect(page.getByText("Local model")).toBeVisible();

    // Open Compare Pair modal
    await page.getByRole("button", { name: "Compare Pair" }).click();
    const dialog = page.getByRole("dialog", { name: /Compare a design pair/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/The brain map is simulated/i)).toBeVisible();
    await expect(dialog.getByLabel(/Explicitly request live model inference/i)).toHaveCount(0);

    // Non-destructive invalid file check
    const inputA = dialog.locator("#upload-design-a");
    const inputB = dialog.locator("#upload-design-b");
    await inputA.setInputFiles({ name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") });
    await expect(dialog.getByRole("alert")).toContainText(/must be PNG, JPEG, or WebP/i);

    // Select real synthetic PNG pair
    const imgA = path.join(REPO_ROOT, "frontend", "public", "presets", "portrait", "a.png");
    const imgB = path.join(REPO_ROOT, "frontend", "public", "presets", "portrait", "b.png");
    const warmup = page.waitForResponse(res => res.url().endsWith("/api/cortex/warmup"));
    await inputA.setInputFiles(imgA);
    await expect(page.getByRole("heading", { name: "Loading local model" })).toBeVisible();
    await saveScreenshot(page, "model-loading.png");
    expect((await (await warmup).json()).provider).toBe("DmlExecutionProvider");
    await expect(dialog.getByText("Local model ready")).toBeVisible();
    await dialog.getByLabel(/Video title/).fill("72 hours alone in the Alps");
    await inputB.setInputFiles(imgB);
    await expect(dialog.getByText("Preparing thumbnail B")).toBeVisible();

    await expect(dialog.getByAltText("Selected Design A preview")).toBeVisible();
    await expect(dialog.getByAltText("Selected Design B preview")).toBeVisible();

    const compareBtn = dialog.getByRole("button", { name: "Run comparison" });
    await expect(compareBtn).toBeEnabled();

    const t0 = performance.now();
    const compareResPromise = page.waitForResponse(
      (res) => res.url().includes("/api/cortex/compare") && res.request().method() === "POST",
    );
    await compareBtn.click();
    await expect(page.getByRole("heading", { name: "Comparing thumbnails" })).toBeVisible();
    const compareRes = await compareResPromise;
    const compareDurationMs = Math.round(performance.now() - t0);

    expect(compareRes.status()).toBe(200);
    const compareJson = (await compareRes.json()) as {
      comparison_id: string;
      provenance: string;
    };
    expect(compareJson.provenance).toBe("synthetic_demo");

    await expect(dialog).toBeHidden();
    await expect(page.getByText("Refreshing brain map")).toBeVisible();
    await saveScreenshot(page, "brain-refresh.png");
    await waitForBrainStageReady(page);
    await expect(page.getByLabel("Thumbnail recommendation")).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "Visual similarity" })).toBeVisible();
    const preset = await (await page.request.get("/presets/portrait/comparison.json")).json();
    expect(compareJson).toMatchObject({
      thumbnail_review: {
        video_title: "72 hours alone in the Alps",
        metrics: expect.arrayContaining([expect.objectContaining({ label: "Title fit" })]),
      },
      visual_similarity: expect.closeTo(preset.visual_similarity, 3),
      design_a: {image_metrics: preset.design_a.image_metrics},
    });
    await expect(page.getByText(`Viewing custom comparison ${compareJson.comparison_id}`)).toBeVisible();
    await expect(page.getByText("SYNTHETIC DEMO · NO BRAIN PREDICTION")).toBeVisible();

    const { canvas } = await waitForBrainStageReady(page);
    const customCanvasPng = decodePng(await canvas.screenshot());
    const customCanvasStats = analyzeBrainCenterPixels(customCanvasPng);
    expect(customCanvasStats.nonBgRatio).toBeGreaterThan(0.12);

    await page.getByRole("button", { name: "See breakdown" }).click();
    await expect(page.getByLabel("Thumbnail analysis")).toContainText("Title fit");
    await saveScreenshot(page, "thumbnail-review.png");
    // Exercise backend /chat and /explain in Grounded Q&A
    await page.getByRole("button", { name: "Ask CortexLab", exact: true }).click();
    const qaSection = page.getByLabel("Offline-First Grounded Question and Answer");
    const routeCheckbox = qaSection.getByLabel("Use the local API for questions");
    await qaSection.getByRole("button", {name:"Compare image measurements"}).click();
    await expect(qaSection.getByText(/SqueezeNet visual similarity/)).toBeVisible();
    await expect(routeCheckbox).toBeVisible();
    await routeCheckbox.check();

    const qaInput = qaSection.getByLabel("Ask a grounded question about the active comparison");
    await qaInput.fill("Which cortical regions diverge most in this uploaded pair?");
    const chatResPromise = page.waitForResponse(
      (res) => res.url().includes("/api/cortex/chat") && res.request().method() === "POST",
    );
    await qaSection.getByRole("button", { name: "Submit question" }).click();
    const chatRes = await chatResPromise;
    expect(chatRes.status()).toBe(200);
    await expect(qaSection.getByText("Local chat", { exact: true })).toBeVisible();

    const explainResPromise = page.waitForResponse(
      (res) => res.url().includes("/api/cortex/explain") && res.request().method() === "POST",
    );
    await qaSection.getByRole("button", { name: "Explain comparison" }).click();
    const explainRes = await explainResPromise;
    expect(explainRes.status()).toBe(200);
    await expect(qaSection.getByText("Local explanation", { exact: true })).toBeVisible();

    await saveScreenshot(page, "desktop-online-custom-compare.png", true);

    // Return to curated preset cleanly
    await page.getByRole("button", { name: /Return to Preset 01/ }).click();
    await expect(page.getByRole("heading", { name: "Pocket Console" })).toBeVisible();
    await page.getByText(/Recent pairs/).click();
    await page.getByRole("button", {name:"Pair 1", exact:true}).click();
    await expect(page.getByRole("heading", { name: "Custom Comparison Pair" })).toBeVisible();
    await page.getByRole("button", {name:"Clear history"}).click();
    await expect(page.getByText(/Recent pairs/)).toHaveCount(0);

    updateMetricsStore({
      online: {
        backendUrl: new URL(compareRes.url()).origin,
        mockGpu: true,
        liveEnabled: false,
        compareRoundTripMs: compareDurationMs,
        comparisonId: compareJson.comparison_id,
        provenance: compareJson.provenance,
        chatStatus: chatRes.status(),
        explainStatus: explainRes.status(),
      },
    });

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.failedRequests).toEqual([]);
  });
});

test("model retry and comparison cancellation retain the pair", async ({ page }) => {
  await page.goto("/studio?upload=1");
  await expect(page.getByText("Ready to compare on this device")).toBeVisible();
  await page.route("**/api/cortex/warmup", route => route.fulfill({ status: 503, body: "" }), { times: 1 });
  const folder = path.join(REPO_ROOT, "frontend", "public", "presets", "landing");
  await page.locator("#upload-design-a").setInputFiles(path.join(folder,"a.png"));
  await expect(page.getByText(/Could not load the local model/)).toBeVisible();
  await page.locator("#upload-design-b").setInputFiles(path.join(folder,"b.png"));
  await expect(page.getByText("Local model ready")).toBeVisible();
  const run = page.getByRole("button", { name: "Run comparison" });
  await run.click();
  await expect(page.getByRole("heading", { name: "Comparing thumbnails" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(run).toBeEnabled();
  for (const side of ["A","B"]) {
    await expect(page.getByAltText("Selected Design " + side + " preview")).toBeVisible();
  }
  await page.waitForTimeout(1000);
  await expect(run).toBeEnabled();
  await expect(page.getByRole("heading", { name: "Pocket Console" })).toBeVisible();
});
