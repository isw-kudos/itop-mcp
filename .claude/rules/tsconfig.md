---
description: Strict TypeScript. Adopt new strict flags incrementally with a baseline/ratchet, not big-bang. Share one tsconfig base package in monorepos.
scope: stack
paths:
  - "**/tsconfig*.json"
  - "**/*.ts"
  - "**/*.tsx"
tags: [typescript, tsconfig, tooling]
source: [collab, votepol, boards, irt-flight-manager]
---

# Strict TypeScript, ratcheted on

## Start strict

New projects enable `"strict": true` from day one, plus the high-value extra flags:

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true, // arr[i] is T | undefined — forces a check
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true
  }
}
```

`typecheck` (`tsc -b --noEmit`) runs in CI and blocks merge. Do not ship a repo whose
type-check script is disabled.

## Turn on a strict flag incrementally — baseline/ratchet, not big-bang

Enabling a strict flag on a large existing codebase can surface thousands of errors.
Flipping it repo-wide in one PR is unreviewable and stalls. Instead:

1. Drive the error count down in **small, typing-only waves** (see the typing-only rule
   — no behaviour changes mixed in).
2. **Catalogue the remainder** by class: genuine bugs (fix), intentionally type-erased,
   known-safe-but-noisy.
3. Adopt a **baseline/ratchet**: CI fails only on **new** errors, not the pre-existing
   backlog. The count can't reach zero while some cases are intentionally left, so
   ratchet down over time rather than blocking on a clean zero.
4. Only rename the disabled type-check script to the enforced one once the number is
   acceptable.

This makes adopting strictness on legacy code safe and continuous instead of a
never-landing mega-PR.

## Share one tsconfig base in monorepos

Define compiler options once in a shared config package (e.g. `@repo/typescript-config`)
and have every package `extend` it. Per-package tsconfigs hold only `include`/`paths`/
`outDir` — never a divergent copy of the compiler options.

```jsonc
// packages/app/tsconfig.json
{
  "extends": "@repo/typescript-config/base.json",
  "include": ["src"]
}
```
