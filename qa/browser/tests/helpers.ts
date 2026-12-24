import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { expect, type Locator, type Page } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../../..");
export const SCREENSHOTS_DIR = path.join(REPO_ROOT, "docs", "screenshots");
export const METRICS_PATH = path.join(REPO_ROOT, "qa", "browser", "qa-metrics.json");

export interface DecodedPng {
  width: number;
  height: number;
  rgba: Uint8Array;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** Decode a standard 8-bit non-interlaced PNG buffer produced by Playwright screenshots. */
export function decodePng(buffer: Buffer): DecodedPng {
  const sig = "89504e470d0a1a0a";
  if (buffer.subarray(0, 8).toString("hex") !== sig) {
    throw new Error("Invalid PNG signature");
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks: Buffer[] = [];

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
        throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
      }
    } else if (type === "IDAT") {
      idatChunks.push(data);
    } else if (type === "IEND") {
      break;
    }
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);

  let inPos = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[inPos++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const val = raw[inPos++];
      const left = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const up = y > 0 ? recon[rowStart - stride + x] : 0;
      const upLeft = y > 0 && x >= bpp ? recon[rowStart - stride + x - bpp] : 0;

      let out = val;
      if (filter === 1) out = (val + left) & 0xff;
      else if (filter === 2) out = (val + up) & 0xff;
      else if (filter === 3) out = (val + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paethPredictor(left, up, upLeft)) & 0xff;
      recon[rowStart + x] = out;
    }
  }

  if (bpp === 4) {
    return { width, height, rgba: recon };
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
    rgba[j] = recon[i];
    rgba[j + 1] = recon[i + 1];
    rgba[j + 2] = recon[i + 2];
    rgba[j + 3] = 255;
  }
  return { width, height, rgba };
}

export interface CanvasVisualStats {
  width: number;
  height: number;
  totalPixels: number;
  nonBgPixels: number;
  nonBgRatio: number;
  chromaticPixels: number;
  uniqueQuantizedColors: number;
  meanLuma: number;
}

/**
 * Inspects center-region pixels of a BrainStage screenshot to verify genuine 3D cortical rendering
 * (excluding outer HUD bars so HUD pills alone cannot satisfy the check).
 */
export function analyzeBrainCenterPixels(png: DecodedPng): CanvasVisualStats {
  const x0 = Math.floor(png.width * 0.22);
  const x1 = Math.floor(png.width * 0.78);
  const y0 = Math.floor(png.height * 0.18);
  const y1 = Math.floor(png.height * 0.80);

  let totalPixels = 0;
  let nonBgPixels = 0;
  let chromaticPixels = 0;
  let lumaSum = 0;
  const colorBuckets = new Set<number>();

  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const idx = (y * png.width + x) * 4;
      const r = png.rgba[idx];
      const g = png.rgba[idx + 1];
      const b = png.rgba[idx + 2];
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumaSum += luma;
      totalPixels += 1;

      // Stage radial background stays dark (~#090c12 to ~#1c273c).
      // Lit pial cortical geometry produces brighter shading or colored heatmap values.
      if (r > 65 || g > 65 || b > 75) {
        nonBgPixels += 1;
      }
      if (Math.max(r, g, b) - Math.min(r, g, b) > 18 && luma > 45) {
        chromaticPixels += 1;
      }
      colorBuckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
    }
  }

  return {
    width: png.width,
    height: png.height,
    totalPixels,
    nonBgPixels,
    nonBgRatio: totalPixels > 0 ? nonBgPixels / totalPixels : 0,
    chromaticPixels,
    uniqueQuantizedColors: colorBuckets.size,
    meanLuma: totalPixels > 0 ? lumaSum / totalPixels : 0,
  };
}

/** Computes fraction of center pixels whose RGB changed significantly between two PNG captures. */
export function computeCenterPixelDiffRatio(a: DecodedPng, b: DecodedPng): number {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`PNG dimension mismatch: ${a.width}x${a.height} vs ${b.width}x${b.height}`);
  }
  const x0 = Math.floor(a.width * 0.22);
  const x1 = Math.floor(a.width * 0.78);
  const y0 = Math.floor(a.height * 0.18);
  const y1 = Math.floor(a.height * 0.80);

  let total = 0;
  let changed = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const idx = (y * a.width + x) * 4;
      const diff =
        Math.abs(a.rgba[idx] - b.rgba[idx]) +
        Math.abs(a.rgba[idx + 1] - b.rgba[idx + 1]) +
        Math.abs(a.rgba[idx + 2] - b.rgba[idx + 2]);
      if (diff > 24) changed += 1;
      total += 1;
    }
  }
  return total > 0 ? changed / total : 0;
}

export async function saveScreenshot(
  target: Page | Locator,
  filename: string,
  fullPage = false,
): Promise<string> {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  const outPath = path.join(SCREENSHOTS_DIR, filename);
  if ("setViewportSize" in target) {
    await target.screenshot({ path: outPath, fullPage });
  } else {
    await target.screenshot({ path: outPath });
  }
  return outPath;
}

export function attachErrorCollectors(page: Page, options: { allowOfflineApiHealth?: boolean } = {}) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      const locUrl = msg.location()?.url ?? "";
      if (
        options.allowOfflineApiHealth &&
        (locUrl.includes("/api/cortex/health") ||
          text.includes("/api/cortex/health") ||
          (text.includes("Failed to load resource") && text.includes("status of 500")))
      ) {
        return;
      }
      consoleErrors.push(`${text}${locUrl ? ` (${locUrl})` : ""}`);
    }
  });

  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  page.on("requestfailed", (req) => {
    const url = req.url();
    if (options.allowOfflineApiHealth && url.includes("/api/cortex/health")) {
      return;
    }
    failedRequests.push(`${req.method()} ${url}: ${req.failure()?.errorText ?? "failed"}`);
  });

  return { consoleErrors, pageErrors, failedRequests };
}

export async function waitForBrainStageReady(page: Page) {
  const stage = page.getByRole("region", {
    name: "Interactive 3D fsaverage5 pial cortical comparison stage",
  });
  await expect(stage).toBeVisible();
  await expect(page.getByText("Loading cortical surface")).toBeHidden({ timeout: 25_000 });
  const canvas = stage.locator("canvas").first();
  await expect(canvas).toBeVisible();

  await expect(page.locator("[data-refreshing=true]")).toHaveCount(0);
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThan(200);
  expect(box!.height).toBeGreaterThan(200);

  // Allow 2 animation frames for Three.js renderTick to flush
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );

  return { stage, canvas, box: box! };
}

export function readMetricsStore(): Record<string, unknown> {
  if (!fs.existsSync(METRICS_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(METRICS_PATH, "utf8")) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function updateMetricsStore(patch: Record<string, unknown>) {
  const current = readMetricsStore();
  const next = { ...current, ...patch, updatedAt: new Date().toISOString() };
  fs.mkdirSync(path.dirname(METRICS_PATH), { recursive: true });
  fs.writeFileSync(METRICS_PATH, JSON.stringify(next, null, 2));
}
