---
description: Biome is the single formatter + linter (replaces ESLint + Prettier).
scope: stack
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.js"
  - "**/*.jsx"
  - "biome.json"
  - "biome.jsonc"
tags: [biome, lint, format, tooling]
source: [collab, votepol, boards]
---

Biome replace ESLint AND Prettier both. No add ESLint, no add Prettier, no configs, no editor extensions — clash with Biome, double work.

Warnings visible-not-blocking. Debt to clear not ignore.

Project have hooks, run Biome auto: pre-commit, agent PostToolUse hook, CI.

Script call biome? Use local binary (`./node_modules/.bin/biome`), skip `npx` — npx slow resolve.

`biome.json` config rules, excluded files/dirs.
