# itop-mcp

Stdio MCP server that exposes the ISW iTop 2.7.1 service desk REST API (`/webservices/rest.php`) as Claude tools. Single package, TypeScript, no database, runs locally.

| Path                 | Purpose                                                                                       |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `src/config.ts`      | Parses env once at startup; password from env or the OS keystore                              |
| `src/keyring.ts`     | OS keystore access (macOS/Windows/Linux) via `@napi-rs/keyring`                               |
| `src/itop-client.ts` | REST calls (`core/get`, `core/create`, `core/update`, `core/apply_stimulus`) and typed errors |
| `src/tools.ts`       | MCP tool definitions; inputs validated with Zod                                               |
| `src/index.ts`       | Entry point: `set-password` command, else starts the server (`src/server.ts`)                 |

Commands: `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm format`. Setup and access requirements: `README.md`.

<!-- BEGIN ISW AGENT STANDARDS (managed by import.mjs) -->
## ISW Agent Standards

Imported modules: agent-workflow, universal-code, code-minimalism, stack-typescript, hooks-biome, ci-github.

Before editing a file, consult the rules in `.claude/rules/` whose frontmatter
`paths:` globs match that file (rules with no `paths:` are always in effect).
Use the skills in `.claude/skills/` (git, commit, branch, pr, plan, …) for their tasks.
Code examples in the rules are TypeScript; apply the same principle in this
project's language.

Update or re-sync with the `/isw-standards:import-isw-standards` skill, or run
`tools/install.sh --update` (or `tools/import.mjs --update`) from agent-standards.
<!-- END ISW AGENT STANDARDS -->
