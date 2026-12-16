import { type ChildProcess, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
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

const BACKEND_PORT = Number(process.env.CORTEX_BACKEND_PORT || 18100);
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;
const COMBINED_DIR = path.resolve(
  process.env.CORTEX_COMBINED_DIR || path.join(os.tmpdir(), "cortexlab-combined-qa"),
);

async function waitForHealth(url: string, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) {
        return (await res.json()) as Record<string, unknown>;
      }
    } catch {
      // Backend still starting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for FastAPI backend at ${url}/health`);
}

test.describe("CortexLab Online Backend Synthetic Upload & Q&A @online", () => {
  let backendProc: ChildProcess | null = null;
  let tmpBadFile: string | null = null;

  test.beforeAll(async () => {
    backendProc = spawn(
      "python",
      ["-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", String(BACKEND_PORT)],
      {
        cwd: REPO_ROOT,
        env: {
          ...process.env,
          MOCK_GPU: "true",
          LIVE_GPU_ENABLED: "false",
          CORTEX_DEFINE_MODAL_APP: "false",
        },
        stdio: "pipe",
      },
    );

    const health = await waitForHealth(BACKEND_URL);
    expect(health.status).toBe("ok");
    expect(health.mock_gpu).toBe(true);
    expect(health.live_enabled).toBe(false);

    tmpBadFile = path.join(os.tmpdir(), `cortex-invalid-${Date.now()}.txt`);
    fs.writeFileSync(tmpBadFile, "not an image");
  });

  test.afterAll(async () => {
    if (tmpBadFile && fs.existsSync(tmpBadFile)) {
      fs.rmSync(tmpBadFile, { force: true });
    }
    if (backendProc && !backendProc.killed) {
      backendProc.kill("SIGTERM");
      await new Promise((r) => setTimeout(r, 400));
      if (process.platform === "win32" && backendProc.pid) {
        try {
          spawn("taskkill", ["/PID", String(backendProc.pid), "/T", "/F"], { stdio: "ignore" });
        } catch {
          // Process already exited
        }
      }
    }
  });

  test("online health, validation guard, synthetic /compare upload, /chat, and /explain @online", async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page, { allowOfflineApiHealth: false });

    const healthRespPromise = page.waitForResponse(
      (res) => res.url().includes("/api/cortex/health") && res.status() === 200,
    );
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await healthRespPromise;
    await waitForBrainStageReady(page);

    await expect(page.getByText("API: Mock Ready")).toBeVisible();

    // Open Compare Pair modal
    await page.getByRole("button", { name: "Compare Pair" }).click();
    const dialog = page.getByRole("dialog", { name: /Compare Custom Design Pair/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/mock_gpu=true · live_enabled=false/)).toBeVisible();
    await expect(
      dialog.getByText(/Live GPU inference is disabled \(MOCK_GPU=true, LIVE_GPU_ENABLED=false\)/),
    ).toBeVisible();
    await expect(dialog.getByLabel(/Explicitly request live model inference/i)).toHaveCount(0);

    // Non-destructive invalid file check
    const inputA = dialog.locator("#upload-design-a");
    const inputB = dialog.locator("#upload-design-b");
    await inputA.setInputFiles(tmpBadFile!);
    await expect(dialog.getByRole("alert")).toContainText(/must be PNG, JPEG, or WebP/i);

    // Select real synthetic PNG pair
    const imgA = path.join(COMBINED_DIR, "frontend", "public", "presets", "portrait", "a.png");
    const imgB = path.join(COMBINED_DIR, "frontend", "public", "presets", "portrait", "b.png");
    await inputA.setInputFiles(imgA);
    await inputB.setInputFiles(imgB);

    await expect(dialog.getByAltText("Selected Design A preview")).toBeVisible();
    await expect(dialog.getByAltText("Selected Design B preview")).toBeVisible();

    const compareBtn = dialog.getByRole("button", { name: "Run /compare" });
    await expect(compareBtn).toBeEnabled();

    const t0 = performance.now();
    const compareResPromise = page.waitForResponse(
      (res) => res.url().includes("/api/cortex/compare") && res.request().method() === "POST",
    );
    await compareBtn.click();
    const compareRes = await compareResPromise;
    const compareDurationMs = Math.round(performance.now() - t0);

    expect(compareRes.status()).toBe(200);
    const compareJson = (await compareRes.json()) as {
      comparison_id: string;
      provenance: string;
    };
    expect(compareJson.provenance).toBe("synthetic_demo");

    await expect(dialog).toBeHidden();
    await expect(page.getByText(`Viewing custom comparison ${compareJson.comparison_id}`)).toBeVisible();
    await expect(page.getByText("SYNTHETIC DEMO · NO NEURAL INFERENCE")).toBeVisible();

    const { canvas } = await waitForBrainStageReady(page);
    const customCanvasPng = decodePng(await canvas.screenshot());
    const customCanvasStats = analyzeBrainCenterPixels(customCanvasPng);
    expect(customCanvasStats.nonBgRatio).toBeGreaterThan(0.12);

    // Exercise backend /chat and /explain in Grounded Q&A
    const qaSection = page.getByLabel("Offline-First Grounded Question and Answer");
    const routeCheckbox = qaSection.getByLabel("Route questions through backend /chat");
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
    await expect(qaSection.getByText("Backend /chat", { exact: true })).toBeVisible();

    const explainResPromise = page.waitForResponse(
      (res) => res.url().includes("/api/cortex/explain") && res.request().method() === "POST",
    );
    await qaSection.getByRole("button", { name: "Run /explain" }).click();
    const explainRes = await explainResPromise;
    expect(explainRes.status()).toBe(200);
    await expect(qaSection.getByText("Backend /explain", { exact: true })).toBeVisible();

    await saveScreenshot(page, "desktop-online-custom-compare.png", true);

    // Return to curated preset cleanly
    await page.getByRole("button", { name: /Return to Preset 01/ }).click();
    await expect(page.getByRole("heading", { name: "Landing Hero Hierarchy" })).toBeVisible();

    updateMetricsStore({
      online: {
        backendUrl: BACKEND_URL,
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
