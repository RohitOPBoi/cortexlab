import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const frontendPort = Number(process.env.CORTEX_FRONTEND_PORT || 13100);
const combinedDir = path.resolve(
  process.env.CORTEX_COMBINED_DIR || path.join(os.tmpdir(), "cortexlab-combined-qa"),
);
const frontendDir = path.join(combinedDir, "frontend");
const baseURL = `http://127.0.0.1:${frontendPort}`;

const webglArgs = [
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  ...(process.env.PW_ANGLE_BACKEND
    ? [`--use-angle=${process.env.PW_ANGLE_BACKEND}`]
    : ["--enable-unsafe-swiftshader"]),
];

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/results.json" }],
  ],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    viewport: { width: 1440, height: 960 },
    launchOptions: {
      args: webglArgs,
    },
  },
  projects: [
    {
      name: "chromium-desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 960 },
        launchOptions: {
          args: webglArgs,
        },
      },
    },
  ],
  webServer: {
    command: `npx next start -H 127.0.0.1 -p ${frontendPort}`,
    cwd: frontendDir,
    url: baseURL,
    reuseExistingServer: !process.env.CI && process.env.PW_REUSE_SERVER === "1",
    timeout: 60_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
