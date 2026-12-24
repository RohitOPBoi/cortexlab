import { expect, test } from "@playwright/test";
import {
  analyzeBrainCenterPixels,
  attachErrorCollectors,
  computeCenterPixelDiffRatio,
  decodePng,
  saveScreenshot,
  updateMetricsStore,
  waitForBrainStageReady,
} from "./helpers";

const PRESETS = [
  { id: "landing", order: 1, title: "Pocket Console", key: "1" },
  { id: "portrait", order: 2, title: "Solo in the Alps", key: "2" },
  { id: "infographic", order: 3, title: "Inside Saturn", key: "3" },
  { id: "interface", order: 4, title: "The Tape Test", key: "4" },
] as const;

test.describe("CortexLab Studio Offline Acceptance & Performance", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/cortex/**", route => route.fulfill({ status: 503 }));
  });

  test("cold and warm load timing + all four offline presets", async ({ page }) => {
    const errors = attachErrorCollectors(page, { allowOfflineApiHealth: true });

    // Cold load
    const coldStart = performance.now();
    const healthPromise = page.waitForResponse((res) =>
      res.url().includes("/api/cortex/health"),
    );
    await page.goto("/studio", { waitUntil: "domcontentloaded" });
    await waitForBrainStageReady(page);
    await expect(page.getByText("SYNTHETIC DEMO · NO BRAIN PREDICTION")).toBeVisible();
    await expect(page.getByText("148 MATCHING REGIONS")).toBeVisible();
    const coldReadyMs = performance.now() - coldStart;
    await healthPromise.catch(() => null);

    const navTimingCold = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      return nav
        ? {
            domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd - nav.startTime),
            loadEventMs: Math.round(nav.loadEventEnd - nav.startTime),
            transferSizeBytes: nav.transferSize,
          }
        : null;
    });

    await expect(page.getByText("Offline Presets")).toBeVisible();

    // Warm reload in same browser context
    const warmStart = performance.now();
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForBrainStageReady(page);
    await expect(page.getByText("SYNTHETIC DEMO · NO BRAIN PREDICTION")).toBeVisible();
    const warmReadyMs = performance.now() - warmStart;

    const navTimingWarm = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      return nav
        ? {
            domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd - nav.startTime),
            loadEventMs: Math.round(nav.loadEventEnd - nav.startTime),
            transferSizeBytes: nav.transferSize,
          }
        : null;
    });

    // Verify all 4 offline presets (cold switch timing + warm cached switch timing)
    const presetTimings: Record<string, { coldSwitchMs: number; warmSwitchMs: number }> = {};

    for (const preset of PRESETS) {
      const t0 = performance.now();
      await page.getByRole("button", { name: new RegExp(preset.title) }).click();
      await expect(page.getByRole("heading", { name: preset.title })).toBeVisible();
      await waitForBrainStageReady(page);
      const coldSwitchMs = Math.round(performance.now() - t0);

      // Verify stimulus PNGs loaded at full 1280x720 resolution
      await page.getByLabel("Design A and Design B visual stimuli").locator("img").evaluateAll(
        imgs => Promise.all(imgs.map(img => (img as HTMLImageElement).decode())),
      );
      const imgSizes = await page
        .getByLabel("Design A and Design B visual stimuli")
        .locator("img")
        .evaluateAll((imgs) =>
          imgs.map((el) => {
            const img = el as HTMLImageElement;
            return {
              complete: img.complete,
              naturalWidth: img.naturalWidth,
              naturalHeight: img.naturalHeight,
            };
          }),
        );
      expect(imgSizes.length).toBe(2);
      for (const size of imgSizes) {
        expect(size.complete).toBe(true);
        expect(size.naturalWidth).toBe(1280);
        expect(size.naturalHeight).toBe(720);
      }

      // Verify 4 proxy readouts & 148 regions & scientific disclaimer
      const proxyPanel = page.getByLabel("Signed Composite Proxy Readouts");
      await expect(proxyPanel.getByText("Visual Focus")).toBeVisible();
      await expect(proxyPanel.getByText("Reward Valuation")).toBeVisible();
      await expect(proxyPanel.getByText("Emotional Pull")).toBeVisible();
      await expect(proxyPanel.getByText("Processing Demand")).toBeVisible();
      await expect(page.getByText("148 MATCHING REGIONS")).toBeVisible();
      await expect(
        page.getByRole("contentinfo").getByText(/no measured-human, subcortical, or diagnostic claims/i),
      ).toBeVisible();

      await saveScreenshot(page, `desktop-${preset.id}.png`, true);
      presetTimings[preset.id] = { coldSwitchMs, warmSwitchMs: 0 };
    }

    // Measure warm cached preset switches (via presetCacheRef)
    for (const preset of PRESETS) {
      const t0 = performance.now();
      await page.getByRole("button", { name: new RegExp(preset.title) }).click();
      await expect(page.getByRole("heading", { name: preset.title })).toBeVisible();
      await waitForBrainStageReady(page);
      presetTimings[preset.id].warmSwitchMs = Math.round(performance.now() - t0);
    }

    updateMetricsStore({
      timing: {
        coldLoadReadyMs: Math.round(coldReadyMs),
        warmReloadReadyMs: Math.round(warmReadyMs),
        navTimingCold,
        navTimingWarm,
        presetTimings,
      },
    });

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.failedRequests).toEqual([]);
  });

  test("failed and superseded preset loads preserve the active comparison", async ({ page }) => {
    await page.goto("/studio");
    await waitForBrainStageReady(page);
    const portrait = "**/presets/portrait/comparison.json";
    await page.route(portrait, route => route.fulfill({ status: 503, body: "" }));
    await page.keyboard.press("2");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Solo in the Alps");
    await expect(page.getByRole("heading", { name: "Pocket Console" })).toBeVisible();
    await page.unroute(portrait);
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Solo in the Alps" })).toBeVisible();

    let resume!: () => void;
    const hold = new Promise<void>(resolve => { resume = resolve; });
    await page.route("**/presets/infographic/comparison.json", async route => {
      await hold;
      await route.continue();
    });
    const delayed = page.waitForRequest("**/presets/infographic/comparison.json");
    await page.keyboard.press("3");
    await delayed;
    await page.keyboard.press("4");
    await expect(page.getByRole("heading", { name: "The Tape Test" })).toBeVisible();
    resume();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: "The Tape Test" })).toBeVisible();
  });

  test("genuine WebGL content, A/B/Diff modes, hemispheres, and region inspection", async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page, { allowOfflineApiHealth: true });
    await page.goto("/studio", { waitUntil: "domcontentloaded" });
    const { stage, canvas } = await waitForBrainStageReady(page);

    // Collect WebGL & browser hardware telemetry
    const glInfo = await page.evaluate(() => {
      const c = document.querySelector("canvas")!;
      const gl =
        (c.getContext("webgl2") as WebGL2RenderingContext | null) ||
        (c.getContext("webgl") as WebGLRenderingContext | null);
      const dbg = gl?.getExtension("WEBGL_debug_renderer_info");
      const stageCanvas = document.querySelector("canvas");
      return {
        userAgent: navigator.userAgent,
        devicePixelRatio: window.devicePixelRatio,
        hardwareConcurrency: navigator.hardwareConcurrency ?? null,
        deviceMemoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
        webglVersion: gl ? gl.getParameter(gl.VERSION) : null,
        shadingLanguageVersion: gl ? gl.getParameter(gl.SHADING_LANGUAGE_VERSION) : null,
        vendor: gl && dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl?.getParameter(gl.VENDOR) ?? null,
        renderer: gl && dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER) ?? null,
        maxTextureSize: gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : null,
        maxVertexAttribs: gl ? gl.getParameter(gl.MAX_VERTEX_ATTRIBS) : null,
        stageCanvasWidthAttr: stageCanvas?.width ?? 0,
        stageCanvasHeightAttr: stageCanvas?.height ?? 0,
        stageCanvasClientWidth: stageCanvas?.clientWidth ?? 0,
        stageCanvasClientHeight: stageCanvas?.clientHeight ?? 0,
      };
    });

    expect(glInfo.renderer).toBeTruthy();
    expect(glInfo.renderer).not.toMatch(/SwiftShader|llvmpipe|WARP|Basic Render Driver/i);
    if (process.env.CORTEX_EXPECT_GPU) expect(glInfo.renderer).toContain(process.env.CORTEX_EXPECT_GPU);
    expect(glInfo.webglVersion).not.toBeNull();
    expect(glInfo.stageCanvasWidthAttr).toBeGreaterThan(200);
    expect(glInfo.stageCanvasHeightAttr).toBeGreaterThan(200);

    // Capture Diff A-B canvas and verify non-blank genuine 3D shaded pixels
    const diffPngBuf = await canvas.screenshot();
    const diffPng = decodePng(diffPngBuf);
    const diffStats = analyzeBrainCenterPixels(diffPng);
    await saveScreenshot(stage, "stage-diff.png");

    expect(diffStats.nonBgRatio).toBeGreaterThan(0.12);
    expect(diffStats.uniqueQuantizedColors).toBeGreaterThan(35);

    // Switch to Design A and Design B
    const modeGroup = stage.getByRole("group", { name: "Cortical display mode" });
    await modeGroup.getByRole("button", { name: "Anatomy" }).click();
    await expect(stage.getByText("Pial surface relief")).toBeVisible();
    await expect(stage.getByText("Normalized Difference (A − B)")).toHaveCount(0);
    const anatomyPng = decodePng(await canvas.screenshot());
    expect(computeCenterPixelDiffRatio(diffPng, anatomyPng)).toBeGreaterThan(0.02);
    await saveScreenshot(stage, "stage-anatomy.png");

    await modeGroup.getByRole("button", { name: "Design A" }).click();
    await expect(modeGroup.getByRole("button", { name: "Design A" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(stage.getByText("Design A Normalized")).toBeVisible();
    await page.waitForTimeout(150);
    const designAPng = decodePng(await canvas.screenshot());
    await saveScreenshot(stage, "stage-design-a.png");

    await modeGroup.getByRole("button", { name: "Design B" }).click();
    await expect(modeGroup.getByRole("button", { name: "Design B" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(stage.getByText("Design B Normalized")).toBeVisible();
    await page.waitForTimeout(150);
    const designBPng = decodePng(await canvas.screenshot());
    await saveScreenshot(stage, "stage-design-b.png");

    const diffVsA = computeCenterPixelDiffRatio(diffPng, designAPng);
    const aVsB = computeCenterPixelDiffRatio(designAPng, designBPng);
    expect(diffVsA).toBeGreaterThan(0.02);
    expect(aVsB).toBeGreaterThan(0.01);

    // Return to Diff A-B
    await modeGroup.getByRole("button", { name: "Diff A−B" }).click();
    await expect(stage.getByText("Normalized Difference (A − B)")).toBeVisible();

    // Hemisphere controls (Both, L, R)
    const hemiGroup = stage.getByRole("group", { name: "Hemisphere visibility filter" });
    await hemiGroup.getByRole("button", { name: "L", exact: true }).click();
    await expect(hemiGroup.getByRole("button", { name: "L", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(stage.getByRole("button", { name: /Regions \(74\)/ })).toBeVisible();
    await page.waitForTimeout(480);
    const leftHemiPng = decodePng(await canvas.screenshot());
    await saveScreenshot(stage, "stage-hemi-left.png");

    await hemiGroup.getByRole("button", { name: "R", exact: true }).click();
    await expect(hemiGroup.getByRole("button", { name: "R", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(stage.getByRole("button", { name: /Regions \(74\)/ })).toBeVisible();
    await page.waitForTimeout(480);
    const rightHemiPng = decodePng(await canvas.screenshot());
    await saveScreenshot(stage, "stage-hemi-right.png");

    expect(computeCenterPixelDiffRatio(leftHemiPng, rightHemiPng)).toBeGreaterThan(0.05);

    await hemiGroup.getByRole("button", { name: "Both" }).click();
    await expect(stage.getByRole("button", { name: /Regions \(148\)/ })).toBeVisible();
    await page.waitForTimeout(480);

    // BrainStage Region Drawer inspection
    await stage.getByRole("button", { name: /Regions \(148\)/ }).click();
    const drawer = stage.locator("#brain-region-drawer");
    await expect(drawer).toBeVisible();
    await drawer.getByLabel("Filter cortical regions").fill("occip");
    const firstOption = drawer.getByRole("option").first();
    await expect(firstOption).toBeVisible();
    await firstOption.click();
    await expect(stage.getByRole("button", { name: "Focus Region" })).toBeVisible();
    await stage.getByRole("button", { name: "Focus Region" }).click();
    await stage.getByRole("button", { name: "Clear" }).click();
    await drawer.getByRole("button", { name: "Close region browser" }).click();
    await expect(drawer).toBeHidden();

    // Regional Cortical Differences panel controls
    const regionalPanel = page.getByLabel("Regional Cortical Surface Differences");
    const regHemiGroup = regionalPanel.getByRole("group", { name: "Hemisphere filter" });
    await regHemiGroup.getByRole("button", { name: "L:" }).click();
    await expect(regionalPanel.getByText("74 MATCHING REGIONS")).toBeVisible();
    await regHemiGroup.getByRole("button", { name: "R:" }).click();
    await expect(regionalPanel.getByText("74 MATCHING REGIONS")).toBeVisible();
    await regHemiGroup.getByRole("button", { name: "All" }).click();
    await expect(regionalPanel.getByText("148 MATCHING REGIONS")).toBeVisible();

    await regionalPanel.getByLabel("Sort cortical regions").selectOption("pos");
    await regionalPanel.getByRole("button", { name: "Show all 148 regions" }).click();
    await expect(regionalPanel.getByRole("button", { name: "Show top 8 regions" })).toBeVisible();

    updateMetricsStore({
      webgl: {
        ...glInfo,
        centerVisualStats: diffStats,
        pixelDiffDiffVsA: Number(diffVsA.toFixed(4)),
        pixelDiffAVsB: Number(aVsB.toFixed(4)),
      },
    });

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.failedRequests).toEqual([]);
  });

  test("supported keyboard controls, stimulus modes, modals, and grounded Q&A", async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page, { allowOfflineApiHealth: true });
    await page.goto("/studio", { waitUntil: "domcontentloaded" });
    const { stage, canvas } = await waitForBrainStageReady(page);

    // 1. Global 1-4 preset keyboard shortcuts
    await page.keyboard.press("2");
    await expect(page.getByRole("heading", { name: "Solo in the Alps" })).toBeVisible();
    await page.keyboard.press("3");
    await expect(page.getByRole("heading", { name: "Inside Saturn" })).toBeVisible();
    await page.keyboard.press("4");
    await expect(page.getByRole("heading", { name: "The Tape Test" })).toBeVisible();
    await page.keyboard.press("1");
    await expect(page.getByRole("heading", { name: "Pocket Console" })).toBeVisible();

    // 2. Stimulus comparison strip modes + Lightbox Escape
    const stimGroup = page.getByRole("group", { name: "Stimulus comparison layout" });
    await stimGroup.getByRole("button", { name: "Split Wipe" }).click();
    const wipeSlider = page.locator("#stimulus-wipe-slider");
    await expect(wipeSlider).toBeVisible();
    await wipeSlider.fill("75");
    await expect(page.getByText("75%")).toBeVisible();

    await stimGroup.getByRole("button", { name: "Focus A" }).click();
    await stimGroup.getByRole("button", { name: "Focus B" }).click();
    await stimGroup.getByRole("button", { name: "Side by Side" }).click();

    await page.getByRole("button", { name: /Inspect .* full size/ }).first().click();
    const lightbox = page.getByRole("dialog", { name: /Expanded preview of Design A/ });
    await expect(lightbox).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(lightbox).toBeHidden();

    // 3. Methodology modal + Escape
    await page.getByRole("button", { name: "Methodology" }).click();
    const methDialog = page.getByRole("dialog", { name: /Methodology, Normalization/ });
    await expect(methDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(methDialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Methodology" })).toBeFocused();

    // 4. Compare Pair modal offline guard + Escape
    await page.getByRole("button", { name: "Compare Pair" }).click();
    const uploadDialog = page.getByRole("dialog", { name: /Compare a design pair/ });
    await expect(uploadDialog).toBeVisible();
    await expect(uploadDialog.getByText(/Backend offline|Local API unavailable/i)).toBeVisible();
    await expect(uploadDialog.getByRole("button", { name: "Run comparison" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(uploadDialog).toBeHidden();

    // 5. BrainStage focused keyboard controls: Arrow orbit and R reset
    await stage.focus();
    const beforeOrbitPng = decodePng(await canvas.screenshot());
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowUp");
    await page.waitForTimeout(150);
    const afterOrbitPng = decodePng(await canvas.screenshot());
    expect(computeCenterPixelDiffRatio(beforeOrbitPng, afterOrbitPng)).toBeGreaterThan(0.01);

    await page.keyboard.press("r");
    await page.waitForTimeout(480);

    // 6. Grounded Q&A quick prompts + custom question (also checks 1-4 don't switch presets while typing)
    await page.getByRole("button", { name: "Ask CortexLab", exact: true }).click();
    const qaSection = page.getByLabel("Offline-First Grounded Question and Answer");
    await expect(qaSection.getByText("Initial Comparison Summary")).toBeVisible();
    await qaSection.getByRole("button", { name: "Which cortical regions changed most?" }).click();
    await expect(
      qaSection.getByText(/Strongest cortical surface divergences \(A − B\)/),
    ).toBeVisible();
    await qaSection.getByRole("button", { name: "Explain normalization & limits" }).click();
    await expect(qaSection.getByText(/joint_minmax normalization/)).toBeVisible();

    const qaInput = qaSection.getByLabel("Ask a grounded question about the active comparison");
    await qaInput.fill("Compare 1 2 3 4 processing demand and recommendations");
    await qaSection.getByRole("button", { name: "Submit question" }).click();
    await expect(
      qaSection.getByText(/Compare 1 2 3 4 processing demand and recommendations/),
    ).toBeVisible();
    // Preset must remain on Landing (1) even though digits 2/3/4 were typed inside input
    await expect(page.getByRole("heading", { name: "Pocket Console" })).toBeVisible();

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.failedRequests).toEqual([]);
  });

  test("BrainStage focused 1/2/3 view-mode shortcuts do not switch active studio preset", async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page, { allowOfflineApiHealth: true });
    await page.goto("/studio", { waitUntil: "domcontentloaded" });
    const { stage } = await waitForBrainStageReady(page);

    await expect(page.getByRole("heading", { name: "Pocket Console" })).toBeVisible();
    await stage.focus();
    await page.keyboard.press("1");
    await expect(stage.getByText("Design A Normalized")).toBeVisible();
    await page.keyboard.press("2");
    await expect(stage.getByText("Design B Normalized")).toBeVisible();
    await page.keyboard.press("3");
    await expect(stage.getByText("Normalized Difference (A − B)")).toBeVisible();

    // Active studio preset should remain on Pocket Console rather than switching to preset 3
    await expect(page.getByRole("heading", { name: "Pocket Console" })).toBeVisible();

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.failedRequests).toEqual([]);
  });

  test("reduced motion OS preference and manual toggle", async ({ page }) => {
    const errors = attachErrorCollectors(page, { allowOfflineApiHealth: true });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/studio", { waitUntil: "domcontentloaded" });
    const { stage } = await waitForBrainStageReady(page);

    const motionBtn = page.getByRole("button", { name: /Motion:/ });
    await expect(motionBtn).toHaveAttribute("aria-pressed", "true");
    await expect(motionBtn).toHaveText(/Motion: Reduced/);
    await expect(page.locator('[data-reduced-motion="true"]')).toHaveCount(1);

    const reducedDur = await motionBtn.evaluate(
      (el) => getComputedStyle(el).transitionDuration,
    );
    const reducedSec = reducedDur.endsWith("ms")
      ? Number.parseFloat(reducedDur) / 1000
      : Number.parseFloat(reducedDur);
    expect(reducedSec).toBeLessThanOrEqual(0.0001);

    // Orbit preset snaps immediately under reduced motion
    await stage.getByRole("button", { name: "Left Lateral" }).click();
    await expect(stage.getByRole("button", { name: "Left Lateral" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Manual override to Standard motion
    await motionBtn.click();
    await expect(motionBtn).toHaveAttribute("aria-pressed", "false");
    await expect(motionBtn).toHaveText(/Motion: Standard/);
    await expect(page.locator('[data-reduced-motion="false"]')).toHaveCount(1);

    // Manual override back to Reduced motion
    await motionBtn.click();
    await expect(motionBtn).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-reduced-motion="true"]')).toHaveCount(1);

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.failedRequests).toEqual([]);
  });

  test("responsive mobile viewport (390x844) layout and WebGL rendering", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const errors = attachErrorCollectors(page, { allowOfflineApiHealth: true });

    await page.goto("/studio", { waitUntil: "domcontentloaded" });
    const { stage, canvas } = await waitForBrainStageReady(page);

    // Check zero horizontal overflow
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);

    // Verify WebGL stage fits mobile viewport and renders genuine pixels
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(300);
    expect(box!.width).toBeLessThanOrEqual(390);
    expect(box!.height).toBeGreaterThanOrEqual(300);

    const mobileStagePng = decodePng(await canvas.screenshot());
    const mobileStats = analyzeBrainCenterPixels(mobileStagePng);
    expect(mobileStats.nonBgRatio).toBeGreaterThan(0.12);

    await saveScreenshot(page, "mobile-landing-top.png", false);
    await saveScreenshot(page, "mobile-landing-full.png", true);
    await saveScreenshot(stage, "mobile-brainstage.png");

    // Verify preset switching works on mobile
    await page.getByRole("button", { name: /The Tape Test/ }).click();
    await expect(page.getByRole("heading", { name: "The Tape Test" })).toBeVisible();
    await waitForBrainStageReady(page);

    updateMetricsStore({
      mobile: {
        viewport: "390x844",
        scrollWidth: overflow.scrollWidth,
        innerWidth: overflow.innerWidth,
        canvasCssWidth: Math.round(box!.width),
        canvasCssHeight: Math.round(box!.height),
        centerNonBgRatio: Number(mobileStats.nonBgRatio.toFixed(4)),
      },
    });

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.failedRequests).toEqual([]);
    await context.close();
  });

  test("WebGL interactive orbit FPS & frame latency benchmark", async ({ page }) => {
    const errors = attachErrorCollectors(page, { allowOfflineApiHealth: true });
    await page.goto("/studio", { waitUntil: "domcontentloaded" });
    const { stage, canvas } = await waitForBrainStageReady(page);
    const box = (await canvas.boundingBox())!;

    // Start frame interval recorder in browser during sustained drag orbit + damping
    await page.evaluate(() => {
      const timestamps: number[] = [];
      let running = true;
      (window as unknown as Record<string, unknown>).__fpsControl = {
        stop: () => {
          running = false;
          return timestamps;
        },
      };
      const tick = (t: number) => {
        timestamps.push(t);
        if (running) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let i = 1; i <= 45; i += 1) {
      await page.mouse.move(cx + i * 4, cy + Math.sin(i / 6) * 24);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
    await page.waitForTimeout(400);

    const timestamps = await page.evaluate(() => {
      const ctl = (window as unknown as Record<string, { stop: () => number[] }>).__fpsControl;
      return ctl.stop();
    });

    const deltas: number[] = [];
    for (let i = 1; i < timestamps.length; i += 1) {
      deltas.push(timestamps[i] - timestamps[i - 1]);
    }
    const sorted = [...deltas].sort((a, b) => a - b);
    const totalDurationMs = timestamps[timestamps.length - 1] - timestamps[0];
    const avgFps = totalDurationMs > 0 ? ((deltas.length / totalDurationMs) * 1000) : 0;
    const medianMs = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const p95Ms = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
    const maxMs = sorted[sorted.length - 1] ?? 0;

    // Also measure rapid A / B / Diff switch responsiveness
    const modeGroup = stage.getByRole("group", { name: "Cortical display mode" });
    const modeSwitchStart = performance.now();
    await modeGroup.getByRole("button", { name: "Design A" }).click();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(undefined))));
    await modeGroup.getByRole("button", { name: "Design B" }).click();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(undefined))));
    await modeGroup.getByRole("button", { name: "Diff A−B" }).click();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(undefined))));
    const threeModeSwitchMs = Math.round(performance.now() - modeSwitchStart);

    expect(avgFps).toBeGreaterThan(15);

    updateMetricsStore({
      performance: {
        orbitFrameCount: deltas.length,
        orbitDurationMs: Math.round(totalDurationMs),
        avgFps: Number(avgFps.toFixed(1)),
        frameDeltaMedianMs: Number(medianMs.toFixed(2)),
        frameDeltaP95Ms: Number(p95Ms.toFixed(2)),
        frameDeltaMaxMs: Number(maxMs.toFixed(2)),
        threeModeSwitchMs,
      },
    });

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.failedRequests).toEqual([]);
  });
});
