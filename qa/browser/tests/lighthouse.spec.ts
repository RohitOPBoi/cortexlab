import { test, expect, chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "./helpers";

if (process.env.CORTEX_LIGHTHOUSE === "1") {
  test("desktop Lighthouse reports", async ({ baseURL }) => {
    test.setTimeout(150_000);
    const summary: Record<string, unknown> = {};
    for (const name of ["landing", "studio"]) {
      const file = path.join(REPO_ROOT, ".cache", name + "-lighthouse.json");
      execFileSync(process.execPath, [
        "node_modules/lighthouse/cli/index.js",
        baseURL + (name === "studio" ? "/studio" : "/"),
        "--preset=desktop", "--only-categories=performance,accessibility", "--quiet",
        "--chrome-flags=--headless --enable-gpu --use-angle=d3d11 --disable-background-networking",
        "--output=json", "--output-path=" + file,
      ], { env: { ...process.env, CHROME_PATH: chromium.executablePath() }, timeout: 65000 });
      const lhr = JSON.parse(fs.readFileSync(file, "utf8"));
      expect(lhr.runtimeError).toBeUndefined();
      summary[name] = {
        version: lhr.lighthouseVersion,
        performance: Math.round(lhr.categories.performance.score * 100),
        accessibility: Math.round(lhr.categories.accessibility.score * 100),
        LCP: lhr.audits["largest-contentful-paint"].displayValue,
        CLS: lhr.audits["cumulative-layout-shift"].displayValue,
      };
    }
    console.table(summary);
    fs.writeFileSync(path.join(REPO_ROOT, "docs/audit/lighthouse-desktop.json"), JSON.stringify(summary, null, 2)+"\n");
  });
}
