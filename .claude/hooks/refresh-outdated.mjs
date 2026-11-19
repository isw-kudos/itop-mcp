#!/usr/bin/env node
// Support script for check-outdated-deps.mjs (NOT a hook itself).
//
// Runs `(pnpm|npm) outdated --json` and writes a normalised snapshot to
// .claude/cache/outdated.json. Skipped if the cache is younger than 24h unless
// invoked with --force. check-outdated-deps.mjs spawns this detached in the
// background so the interactive hook never blocks on the network; you can also
// wire it to a package.json script, e.g. "outdated:refresh".
//
// Normalised cache shape (package-manager-agnostic):
//   { "refreshedAt": "<iso>", "packages": { "<name>": { "latest": "<version>" } } }
//
// Dependency-free Node. Never throws — a failed refresh just leaves the old
// cache (or no cache) in place.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE_PATH = resolve(REPO_ROOT, ".claude/cache/outdated.json");
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const force = process.argv.includes("--force");

if (!force) {
  try {
    const age = Date.now() - statSync(CACHE_PATH).mtimeMs;
    if (age < MAX_AGE_MS) process.exit(0);
  } catch {
    // missing cache — fall through and build it
  }
}

const pm = detectPackageManager();
const packages = pm === "pnpm" ? runPnpmOutdated() : runNpmOutdated();
if (!packages) process.exit(0);

mkdirSync(dirname(CACHE_PATH), { recursive: true });
writeFileSync(
  CACHE_PATH,
  `${JSON.stringify(
    { refreshedAt: new Date().toISOString(), packageManager: pm, packages },
    null,
    2,
  )}\n`,
);

// Prefer pnpm when a pnpm lockfile/workspace is present; otherwise npm.
function detectPackageManager() {
  if (
    existsSync(resolve(REPO_ROOT, "pnpm-lock.yaml")) ||
    existsSync(resolve(REPO_ROOT, "pnpm-workspace.yaml"))
  ) {
    return "pnpm";
  }
  return "npm";
}

// pnpm outdated --json → { "<name>": { current, latest, ... } }
// (also handles the older { "<name>": { latestManifest: { version } } } shape).
function runPnpmOutdated() {
  const raw = capture("pnpm", ["outdated", "--recursive", "--format", "json"]);
  const parsed = safeParse(raw);
  if (!parsed || typeof parsed !== "object") return null;
  const out = {};
  for (const [name, info] of Object.entries(parsed)) {
    const latest = info?.latest ?? info?.latestManifest?.version;
    if (latest) out[name] = { latest };
  }
  return out;
}

// npm outdated --json → { "<name>": { current, wanted, latest, ... } }.
// npm exits non-zero when anything is outdated, so we read stdout regardless.
function runNpmOutdated() {
  const raw = capture("npm", ["outdated", "--json", "--long"]);
  const parsed = safeParse(raw);
  if (!parsed || typeof parsed !== "object") return null;
  const out = {};
  for (const [name, entry] of Object.entries(parsed)) {
    // npm may return an array of entries per package in workspaces.
    const info = Array.isArray(entry) ? entry[0] : entry;
    if (info?.latest) out[name] = { latest: info.latest };
  }
  return out;
}

function capture(cmd, args) {
  const result = spawnSync(cmd, args, {
    cwd: REPO_ROOT,
    encoding: "utf8",
    shell: true,
    timeout: 60_000,
  });
  // Both pnpm and npm print the JSON report to stdout even on a non-zero exit.
  return result.stdout?.trim() || "";
}

function safeParse(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
