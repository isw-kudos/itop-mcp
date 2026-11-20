# Ship itop-mcp as a Claude Desktop extension (.mcpb)

## Context

The server works in Claude Code (`claude mcp add`), but Claude Desktop Chat and
Cowork do not read Claude Code's MCP config, so they do not see it.

The Huddo plugins (`isw-kudos/huddo-claude-plugin`) are a Claude plugin
marketplace. That works for Huddo because its servers are remote (HTTP + OAuth).
Per Anthropic's plugin platform table
(<https://claude.com/docs/plugins/platform-support>), Desktop Chat loads only
remote MCP servers from a plugin, not local (stdio) ones. Chat loads a local
server only from a Desktop Extension (`.mcpb`) or `claude_desktop_config.json`.

Goal: build an `itop.mcpb` that a person installs into Claude Desktop by
double-clicking it. Desktop asks for the iTop URL, login and password.

Out of scope: a plugin marketplace (Chat would still not see the server), and
changes to the tools.

## Architecture

```
pnpm pack:mcpb
  └─ scripts/pack-mcpb.sh
       build/mcpb/                  staging dir (gitignored)
         manifest.json              mcpb/manifest.json + version from package.json
         package.json, pnpm-lock.yaml
         dist/                      tsc output
         node_modules/              pnpm install --prod, node-linker=hoisted (real files, no symlinks)
       └─ mcpb validate + mcpb pack → build/itop.mcpb

Claude Desktop (built-in Node)
  └─ node ${__dirname}/dist/index.js
       env ITOP_URL / ITOP_USER / ITOP_PASSWORD ← user_config (password: sensitive)
```

The password comes from Desktop's `sensitive` user_config, so the extension does
not use `@napi-rs/keyring`. `config.ts` loads the keyring module only when
`ITOP_PASSWORD` is unset. This keeps the bundle platform-neutral: CI builds it on
Linux, and the Linux-only keyring binary in it is never loaded.

## Key interfaces

- `mcpb/manifest.json` — MCPB manifest 0.3, `server.type: "node"`,
  `entry_point: "dist/index.js"`, `user_config` keys `itop_url` (default
  `https://servicedesk.isw.net.au`), `itop_user`, `itop_password` (sensitive).
- `pnpm pack:mcpb` → `build/itop.mcpb`.
- Release: release-please (`.github/workflows/release-please.yml`) opens a release
  PR; merging it tags `vX.Y.Z` and creates the GitHub release. The tag runs
  `.github/workflows/release.yml`, which attaches `itop.mcpb`.

## Implementation Order

- [x] 1. Load the keyring module lazily in `src/config.ts`.
- [x] 2. Add `mcpb/manifest.json` and `scripts/pack-mcpb.sh`; add the
      `@anthropic-ai/mcpb` dev dependency and the `pack:mcpb` script.
- [x] 3. CI: run `pnpm pack:mcpb` in `ci.yml`; add `release.yml`.
      _deviation: `ci.yml` runs `sh scripts/pack-mcpb.sh` after its existing build step,
  to avoid a second `tsc`. `release.yml` checks the tag against `package.json`
  and turns off the setup-node cache (zizmor cache-poisoning finding)._
- [x] 4. Build locally, validate, and inspect the bundle (size, entry point
      starts with only env config).
      _result: 4.0 MB packed, 12.8 MB unpacked. With `@napi-rs/keyring` deleted from
  the unpacked bundle, the server still starts and lists all 7 tools._
- [x] 5. README: Claude Desktop install section.
- [x] 6. Manual test in Desktop Chat and a local Cowork session (user).
      _result: installed from `build/itop.mcpb`; the user confirmed it works in Chat and Cowork._

- [x] 7. Automate releases with release-please, set up as in
      `isw-kudos/renovate-dashboard`: `release-please-config.json`,
      `.release-please-manifest.json`, `release-please.yml` (HUDDO_DEVOPS App
      token), `pr-title.yml`. `release.yml` now uploads to the existing release.
      `src/server.ts` carries an `x-release-please-version` marker.
      _deviation: added after review. The first plan had only a manual tag push._
- [ ] 8. Org admin: give `itop-mcp` access to the HUDDO_DEVOPS App (install on
      the repo; `HUDDO_DEVOPS_GITHUB_APP_ID` variable and private-key secret).

## Verification

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm pack:mcpb
npx @anthropic-ai/mcpb info build/itop.mcpb
```

Then install `build/itop.mcpb` in Claude Desktop (Settings > Extensions), and ask
Chat for "my open iTop tickets".

## Notes / Deferred

- Rejected: plugin marketplace like Huddo. Desktop Chat ignores local servers in
  plugins. Cowork also does not prompt for plugin `userConfig`, so the login and
  password would have no source there.
- Rejected: esbuild single-file bundle. Smaller, but adds a build dependency;
  a hoisted production install is enough.
- Cowork support for standalone `.mcpb` extensions is not documented. Step 6
  confirmed it works in a local Cowork session.
- Not documented: where Desktop stores `sensitive` values. Anthropic's spec only
  says "store securely".
- Updates are manual: install the newer `.mcpb` from the latest release.
- Rejected: semantic-release. It does not write the version back to
  `package.json` without pushing to protected `main`, and the bundle takes its
  version from `package.json`. It also releases on every merge, with no release
  PR to review.
- The manifest starts empty with `initial-version: 0.1.0`, so the first release
  is `v0.1.0`.
- The skill that ships with the Huddo plugins has no `.mcpb` equivalent. If the
  model needs usage guidance, add MCP server `instructions` in `src/server.ts`.
