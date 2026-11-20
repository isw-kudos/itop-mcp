# Progress — stefan-hattrell

## 2026-11-20

### Accomplished

- Claude Desktop Chat and Cowork did not see the server: they do not read Claude Code's MCP config. Added a Desktop extension build: `mcpb/manifest.json`, `scripts/pack-mcpb.sh`, `pnpm pack:mcpb` → `build/itop.mcpb`.
- `config.ts` loads the keyring module only when `ITOP_PASSWORD` is unset. The extension passes the password from Desktop's settings.
- CI packs the bundle on every run. A `v*` tag runs `release.yml`, which attaches `itop.mcpb` to a GitHub release.
- Plan: `docs/plans/2026-11-20-mcpb-desktop-extension.md`.
- Installed the extension in Claude Desktop: it works in Chat and in Cowork.
- Automated releases with release-please (same setup as renovate-dashboard) and added a PR title check.

### Decisions

- `.mcpb`, not a Huddo-style plugin marketplace. Desktop Chat loads only remote MCP servers from plugins, and Cowork does not prompt for plugin settings.
- Production install with `node-linker=hoisted`, not an esbuild bundle: no new build dependency.
- release-please, not semantic-release: it bumps `package.json` through a reviewed release PR, and the bundle reads its version from there.

### Next Steps

- Org admin: give the repo access to the HUDDO_DEVOPS GitHub App (app install, `HUDDO_DEVOPS_GITHUB_APP_ID` variable, private-key secret). Until then release-please fails on `main`.
- Then merge the first release PR to publish `v0.1.0`.

## 2026-11-19

Fixed `itop_add_log` permission errors: writes now go to the object's real class, and the login latch fires only on login rejections. Added `pnpm test`.
