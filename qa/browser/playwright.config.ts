import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const port = 13100;
const baseURL = `http://127.0.0.1:${port}`;
const python = process.env.CORTEX_PYTHON || path.join(root, ".runtime/python/cpython-3.12.13-windows-x86_64-none/python.exe");
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(root, ".cache/browsers");
process.env.TMP = process.env.TEMP = path.join(root, ".cache/tmp");

export default defineConfig({
  testDir: "./tests",
  timeout: 45000,
  expect: { timeout: 6000 },
  workers: 1,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "test-results/results.json" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    viewport: { width: 1440, height: 960 },
    channel: "chromium",
    launchOptions: {
      args: ["--enable-gpu", ...(process.platform === "win32" ? ["--use-angle=d3d11"] : [])],
    },
  },
  webServer: {
    command: `"${python}" -m uvicorn backend.server:app --host 127.0.0.1 --port ${port}`,
    cwd: root,
    env: {
      PYTHONPATH: path.join(root, ".runtime/packages"),
      MOCK_GPU: "true",
      LIVE_GPU_ENABLED: "false",
      GENAI_ENABLED: "false",
      CORTEX_DEFINE_MODAL_APP: "false",
    },
    url: baseURL + "/api/cortex/health",
    timeout: 30000,
  },
});
