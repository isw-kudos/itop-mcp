#!/usr/bin/env node
// PostToolUse hook (matcher: Edit|Write)
// Runs `biome check --write` on just the file the agent edited, so agent output
// is continuously formatted/lint-fixed with zero prompting. Non-blocking: Biome
// exits non-zero on unfixable issues, but this hook always exits 0 so it never
// halts the agent.
//
// Wire in .claude/settings.json:
//   "hooks": {
//     "PostToolUse": [
//       {
//         "matcher": "Edit|Write",
//         "hooks": [
//           { "type": "command", "command": "node .claude/hooks/format-on-write.mjs" }
//         ]
//       }
//     ]
//   }
//
// Dependency-free Node. Reads the tool payload as JSON from stdin.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

// Only touch files Biome understands. Anything else is a no-op.
const SUPPORTED = /\.(ts|tsx|js|jsx|mjs|cjs|json|jsonc)$/;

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

  if (!filePath || !SUPPORTED.test(filePath)) process.exit(0);

  const [cmd, baseArgs] = biomeCommand();

  // --no-errors-on-unmatched: don't error when the file is ignored/unknown.
  // --files-ignore-unknown=true: silently skip file types Biome can't handle.
  // We intentionally ignore the exit code so unfixable lint errors never block.
  spawnSync(
    cmd,
    [
      ...baseArgs,
      "check",
      "--write",
      "--no-errors-on-unmatched",
      "--files-ignore-unknown=true",
      filePath,
    ],
    { stdio: "ignore" },
  );

  process.exit(0);
});

// Prefer the local binary (no npx resolution overhead, ~200ms saved); fall back
// to `npx @biomejs/biome` so the hook still works without a local install.
function biomeCommand() {
  const local = "./node_modules/.bin/biome";
  if (existsSync(local)) return [local, []];
  return ["npx", ["--yes", "@biomejs/biome"]];
}
