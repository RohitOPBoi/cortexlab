import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const qaBrowserDir = path.resolve(__dirname, "..");
const mainRoot = path.resolve(process.env.CORTEX_MAIN_ROOT || path.resolve(qaBrowserDir, "../.."));
const studioRoot = path.resolve(process.env.CORTEX_STUDIO_ROOT || path.resolve(mainRoot, "../cortex-studio"));
const destRoot = path.resolve(
  process.env.CORTEX_COMBINED_DIR || path.join(os.tmpdir(), "cortexlab-combined-qa"),
);

const STUDIO_FILES = [
  "frontend/package.json",
  "frontend/package-lock.json",
  "frontend/next.config.ts",
  "frontend/tsconfig.json",
  "frontend/eslint.config.mjs",
  "frontend/postcss.config.mjs",
  "frontend/vitest.config.mts",
  "frontend/public/presets/manifest.json",
  "frontend/public/presets/landing/a.png",
  "frontend/public/presets/landing/b.png",
  "frontend/public/presets/portrait/a.png",
  "frontend/public/presets/portrait/b.png",
  "frontend/public/presets/infographic/a.png",
  "frontend/public/presets/infographic/b.png",
  "frontend/public/presets/interface/a.png",
  "frontend/public/presets/interface/b.png",
];

const STUDIO_DIRS = [
  "frontend/src/app",
  "frontend/src/components/studio",
  "frontend/src/hooks",
  "frontend/src/lib",
  "frontend/src/types",
  "frontend/src/__tests__",
];

function gitStdout(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function copyRecursive(src, dst) {
  if (!fs.existsSync(src)) {
    throw new Error(`Missing source path: ${src}`);
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(src, dst, { recursive: true, force: true });
}

function main() {
  const skipInstall = process.argv.includes("--skip-install");
  const skipBuild = process.argv.includes("--skip-build");

  const mainHead = gitStdout(mainRoot, ["rev-parse", "--short", "HEAD"]);
  const studioHead = gitStdout(studioRoot, ["rev-parse", "--short", "HEAD"]);
  let studioMergeBase = "";
  try {
    studioMergeBase = gitStdout(studioRoot, ["merge-base", "HEAD", "main"]).slice(0, 7);
  } catch {
    studioMergeBase = studioHead;
  }
  const studioStatus = gitStdout(studioRoot, ["status", "--porcelain"]);
  const studioHasCommittedDelta = studioHead !== studioMergeBase && studioStatus.length === 0;

  // Preserve node_modules if target already exists and package-lock hasn't changed
  const prevLockPath = path.join(destRoot, "frontend", "package-lock.json");
  const nextLockPath = path.join(studioRoot, "frontend", "package-lock.json");
  const hadNodeModules = fs.existsSync(path.join(destRoot, "frontend", "node_modules"));
  const sameLock =
    hadNodeModules &&
    fs.existsSync(prevLockPath) &&
    fs.existsSync(nextLockPath) &&
    fs.readFileSync(prevLockPath, "utf8") === fs.readFileSync(nextLockPath, "utf8");

  fs.mkdirSync(destRoot, { recursive: true });

  // Copy main contracts & frontend (preserving node_modules when reusing)
  copyRecursive(path.join(mainRoot, "contracts"), path.join(destRoot, "contracts"));

  for (const rel of ["frontend/public", "frontend/src"]) {
    const target = path.join(destRoot, rel);
    fs.rmSync(target, { recursive: true, force: true });
    copyRecursive(path.join(mainRoot, rel), target);
  }

  let studioSourceMode = "working_tree_pending_commit";
  if (studioHasCommittedDelta) {
    studioSourceMode = `committed_tree_${studioHead}`;
    // Extract studio committed files into a staging folder
    const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), "cortex-studio-tree-"));
    try {
      const tarPath = path.join(stageDir, "studio.tar");
      execFileSync("git", ["archive", "--format=tar", "-o", tarPath, "HEAD"], { cwd: studioRoot });
      execFileSync("tar", ["-xf", tarPath, "-C", stageDir]);
      for (const rel of STUDIO_FILES) {
        copyRecursive(path.join(stageDir, rel), path.join(destRoot, rel));
      }
      for (const rel of STUDIO_DIRS) {
        const dst = path.join(destRoot, rel);
        fs.rmSync(dst, { recursive: true, force: true });
        copyRecursive(path.join(stageDir, rel), dst);
      }
    } finally {
      fs.rmSync(stageDir, { recursive: true, force: true });
    }
  } else {
    for (const rel of STUDIO_FILES) {
      copyRecursive(path.join(studioRoot, rel), path.join(destRoot, rel));
    }
    for (const rel of STUDIO_DIRS) {
      const dst = path.join(destRoot, rel);
      fs.rmSync(dst, { recursive: true, force: true });
      copyRecursive(path.join(studioRoot, rel), dst);
    }
  }

  const frontendDir = path.join(destRoot, "frontend");
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";

  if (!skipInstall && !sameLock) {
    execFileSync(npmCmd, ["ci"], { cwd: frontendDir, stdio: "inherit", shell: process.platform === "win32" });
  }
  if (!skipBuild) {
    const backendUrl = process.env.CORTEX_BACKEND_URL || "http://127.0.0.1:18100";
    execFileSync(npmCmd, ["run", "build"], {
      cwd: frontendDir,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: { ...process.env, CORTEX_BACKEND_URL: backendUrl },
    });
  }

  console.log(
    JSON.stringify(
      {
        mainRoot,
        mainHead,
        studioRoot,
        studioHead,
        studioSourceMode,
        destRoot,
        reusedNodeModules: sameLock,
      },
      null,
      2,
    ),
  );
}

main();
