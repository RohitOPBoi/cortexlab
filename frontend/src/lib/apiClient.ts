import { validateComparison } from "@/lib/validateComparison";
import type { BackendHealth, CompareResponse } from "@/types/comparison";

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (configured && configured.length > 0) {
    return configured.replace(/\/+$/, "");
  }
  return "/api/cortex";
}

export async function fetchBackendHealth(
  timeoutMs = 2500,
): Promise<BackendHealth> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${getApiBaseUrl()}/health`, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      return {
        ok: false,
        status: "error",
        live_enabled: false,
        mock_gpu: true,
        live_compare: false,
        message: `Local API unavailable (HTTP ${res.status}). You can still explore all four presets.`,
      };
    }
    const json = (await res.json()) as {
      status?: unknown;
      live_enabled?: unknown;
      mock_gpu?: unknown;
      capabilities?: { live_compare?: unknown };
    };
    const mockGpu = json.mock_gpu === undefined ? true : Boolean(json.mock_gpu);
    const liveEnabled = Boolean(json.live_enabled);
    const liveCompare =
      json.capabilities?.live_compare !== undefined
        ? Boolean(json.capabilities.live_compare)
        : liveEnabled && !mockGpu;

    return {
      ok: true,
      status: "online",
      live_enabled: liveEnabled,
      mock_gpu: mockGpu,
      live_compare: liveCompare,
      message:
        typeof json.status === "string"
          ? `Connected (${json.status})`
          : "Connected",
    };
  } catch {
    return {
      ok: false,
      status: "offline",
      live_enabled: false,
      mock_gpu: true,
      live_compare: false,
      message: "Backend offline — running self-contained local presets",
    };
  } finally {
    clearTimeout(timer);
  }
}

export type CompareUploadResult =
  | { ok: true; data: CompareResponse }
  | { ok: false; error: string };

export const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

/** Matches backend/images.py limits: 8 MiB, 16 MP, 8192 px max side. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_UPLOAD_PIXELS = 16_000_000;
export const MAX_UPLOAD_SIDE = 8192;

export function validateUploadFile(file: File, label: string): string | null {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return `${label} must be PNG, JPEG, or WebP (received "${file.type || "unknown"}").`;
  }
  if (file.size <= 0) {
    return `${label} cannot be empty.`;
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `${label} exceeds the 8 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
  }
  return null;
}

export async function validateUploadDimensions(
  file: File,
  label: string,
): Promise<string | null> {
  if (typeof createImageBitmap !== "function") {
    return null;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    bitmap.close();
    if (width <= 0 || height <= 0) {
      return `${label} has invalid dimensions.`;
    }
    if (Math.max(width, height) > MAX_UPLOAD_SIDE) {
      return `${label} exceeds max side length of ${MAX_UPLOAD_SIDE}px (${width}×${height}).`;
    }
    if (width * height > MAX_UPLOAD_PIXELS) {
      return `${label} exceeds 16 megapixels (${width}×${height}).`;
    }
    return null;
  } catch {
    return `${label} could not be decoded as a valid image.`;
  }
}

export async function uploadDesignComparison(
  designA: File,
  designB: File,
  options: { liveOptIn?: boolean; signal?: AbortSignal; videoTitle?: string } = {},
): Promise<CompareUploadResult> {
  const errA = validateUploadFile(designA, "Design A");
  if (errA) return { ok: false, error: errA };
  const errB = validateUploadFile(designB, "Design B");
  if (errB) return { ok: false, error: errB };

  const dimErrA = await validateUploadDimensions(designA, "Design A");
  if (dimErrA) return { ok: false, error: dimErrA };
  const dimErrB = await validateUploadDimensions(designB, "Design B");
  if (dimErrB) return { ok: false, error: dimErrB };

  const useLive = options.liveOptIn === true;
  const form = new FormData();
  form.append("design_a", designA);
  form.append("design_b", designB);
  const title = options.videoTitle?.trim();
  if (title) form.append("video_title", title);
  form.append("mode", useLive ? "live" : "synthetic");
  form.append("consent", useLive ? "true" : "false");

  // Live adapter manages a 240s budget if explicitly opted in.
  const timeoutMs = useLive ? 250000 : 45000;
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const res = await fetch(`${getApiBaseUrl()}/compare`, {
      method: "POST",
      body: form,
      signal: options.signal ? AbortSignal.any([timeout, options.signal]) : timeout,
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = (await res.json()) as { detail?: string; message?: string };
        detail = errJson.detail || errJson.message || detail;
      } catch {
        // Keep HTTP status fallback
      }
      return {
        ok: false,
        error: `Comparison upload failed (${detail}). Active comparison was preserved.`,
      };
    }

    const payload: unknown = await res.json();
    const validated = validateComparison(payload);
    if (!validated.ok) {
      return {
        ok: false,
        error: `Invalid backend comparison schema: ${validated.errors[0]}. Active comparison was preserved.`,
      };
    }

    return { ok: true, data: validated.data };
  } catch {
    if (options.signal?.aborted) return { ok: false, error: "Comparison cancelled." };
    const msg = timeout.aborted
        ? `Request timed out after ${Math.round(timeoutMs / 1000)}s`
        : "Backend unreachable";
    return {
      ok: false,
      error: `${msg}. Active comparison was preserved.`,
    };
  }
}

export async function requestBackendExplain(
  comparisonId: string,
): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${getApiBaseUrl()}/explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        comparison_id: comparisonId,
        question: "Explain this comparison",
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Backend /explain returned HTTP ${res.status}.` };
    }
    const json = (await res.json()) as { summary?: string; explanation?: string };
    const text = json.summary || json.explanation;
    if (!text) {
      return { ok: false, error: "Backend /explain returned an empty response." };
    }
    return { ok: true, summary: text };
  } catch {
    return { ok: false, error: "Backend /explain unavailable." };
  } finally {
    clearTimeout(timer);
  }
}

export async function requestBackendChat(
  comparisonId: string,
  question: string,
): Promise<{ ok: true; answer: string } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${getApiBaseUrl()}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ comparison_id: comparisonId, question }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Backend /chat returned HTTP ${res.status}.` };
    }
    const json = (await res.json()) as { answer?: string; reply?: string };
    const text = json.answer || json.reply;
    if (!text) {
      return { ok: false, error: "Backend /chat returned an empty response." };
    }
    return { ok: true, answer: text };
  } catch {
    return { ok: false, error: "Backend /chat unavailable." };
  } finally {
    clearTimeout(timer);
  }
}
