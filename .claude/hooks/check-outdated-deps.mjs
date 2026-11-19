#!/usr/bin/env node
// PostToolUse hook (matcher: Edit|Write)
// When the agent edits a package.json or a pnpm-workspace.yaml `catalog:`, this
// reads a cached `outdated` snapshot and emits advisory additionalContext naming
// any referenced dependency that is one or more MAJOR versions behind, so the
// agent can bump-or-pin deliberately. Purely advisory — it NEVER blocks (exit 0).
//
// The snapshot lives at .claude/cache/outdated.json and is produced by
// refresh-outdated.mjs. If it is missing or older than 24h, this hook kicks off
// a DETACHED background refresh and returns immediately, so the current edit is
// never delayed by a network call. The freshly-built cache is used on the next
// edit.
//
// Wire in .claude/settings.json (same matcher as format-on-write; both run):
//   "hooks": {
//     "PostToolUse": [
//       {
//         "matcher": "Edit|Write",
//         "hooks": [
//           { "type": "command", "command": "node .claude/hooks/check-outdated-deps.mjs" }
//         ]
//       }
//     ]
//   }
//
// Dependency-free Node. Reads the tool payload as JSON from stdin.

import { spawn } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE_PATH = resolve(REPO_ROOT, ".claude/cache/outdated.json");
const REFRESH_SCRIPT = resolve(REPO_ROOT, ".claude/hooks/refresh-outdated.mjs");
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.resume();
process.stdin.on("data", (chunk) => {
  input += chunk;
});
process.stdin.on("end", () => {
  let filePath;
  try {
    const data = JSON.parse(input);
    filePath = (data.tool_input || data).file_path;
  } catch {
    process.exit(0);
  }
  if (!filePath) process.exit(0);

  const rel = relative(REPO_ROOT, filePath);
  if (!isDependencyFile(rel)) process.exit(0);

  // Kick a background refresh if the cache is stale, but never wait on it.
  maybeRefreshCacheInBackground();

  const cache = loadCache();
  if (!cache?.packages) process.exit(0);

  const entries = rel.endsWith("pnpm-workspace.yaml")
    ? parseCatalog(filePath)
    : parsePackageJson(filePath);

  const flagged = [];
  for (const [name, version] of entries) {
    if (!isComparableRange(version)) continue;
    const latest = cache.packages[name]?.latest;
    if (!latest) continue;
    const currentMajor = majorOf(version);
    const latestMajor = majorOf(latest);
    if (currentMajor == null || latestMajor == null) continue;
    if (latestMajor > currentMajor) {
      flagged.push({ name, version, latest, delta: latestMajor - currentMajor });
    }
  }

  if (flagged.length > 0) {
    const lines = [`Outdated dependencies referenced in ${rel}:`];
    for (const f of flagged) {
      lines.push(
        `  - ${f.name}: ${f.version} -> ${f.latest} available (${f.delta} major behind)`,
      );
    }
    lines.push(
      "Suggestion: bump to the latest major if compatible, or pin an exact version to silence this advisory.",
    );
    process.stdout.write(
      `${JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: lines.join("\n"),
        },
      })}\n`,
    );
  }

  process.exit(0);
});

// Match any package.json (root, apps/*, packages/*, workspaces) or a pnpm catalog.
function isDependencyFile(rel) {
  if (rel === "pnpm-workspace.yaml") return true;
  return rel === "package.json" || rel.endsWith("/package.json");
}

function loadCache() {
  try {
    return JSON.parse(readFileSync(CACHE_PATH, "utf8"));
  } catch {
    return null;
  }
}

function maybeRefreshCacheInBackground() {
  try {
    const age = Date.now() - statSync(CACHE_PATH).mtimeMs;
    if (age < MAX_AGE_MS) return;
  } catch {
    // no cache yet — fall through and build one
  }
  const child = spawn("node", [REFRESH_SCRIPT], {
    detached: true,
    stdio: "ignore",
    cwd: REPO_ROOT,
  });
  child.unref();
}

function parsePackageJson(filePath) {
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return [];
  }
  const out = [];
  for (const section of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
    const block = pkg[section];
    if (!block) continue;
    for (const [name, version] of Object.entries(block)) {
      if (typeof version === "string") out.push([name, version]);
    }
  }
  return out;
}

// Minimal YAML scan for the pnpm-workspace.yaml top-level `catalog:` block.
function parseCatalog(filePath) {
  let text;
  try {
    text = readFileSync(filePath, "utf8");
  } catch {
    return [];
  }
  const out = [];
  let inCatalog = false;
  for (const raw of text.split("\n")) {
    if (/^catalog:\s*$/.test(raw)) {
      inCatalog = true;
      continue;
    }
    if (inCatalog) {
      if (/^\S/.test(raw)) break; // dedent — end of the catalog block
      const m = raw.match(/^\s+["']?([^"'\s:]+)["']?\s*:\s*["']?([^"'\s#]+)["']?/);
      if (m) out.push([m[1], m[2]]);
    }
  }
  return out;
}

// Only compare caret/tilde ranges. Skip workspace:/catalog:/git/link/file specs
// and exact pins (an exact pin is treated as an intentional hold) and complex
// ranges we can't reason about.
function isComparableRange(version) {
  const v = version.trim();
  if (!v) return false;
  if (/^(workspace|catalog|link|file|portal|github|git\+|npm):/.test(v)) return false;
  if (v === "*" || v === "latest") return false;
  if (v.startsWith("http")) return false;
  if (v.includes("/")) return false; // git shorthand like user/repo
  if (/\s|\|\|/.test(v)) return false; // complex range
  if (/^[<>=]/.test(v)) return false;
  if (v.startsWith("^") || v.startsWith("~")) return true;
  return false; // exact pin → intentional, skip
}

function majorOf(version) {
  const m = version.match(/(\d+)\./);
  return m ? Number(m[1]) : null;
}
