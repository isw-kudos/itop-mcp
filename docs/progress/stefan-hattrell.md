# Progress — stefan-hattrell

## 2026-12-03

### Accomplished

- Security audit before making the repo public. No secrets in the code, the full git history, the Actions logs, or the PR text.
- `ITOP_URL` now accepts `https` only: every REST call sends the password in the request body.
- REST calls use `redirect: "manual"`: `fetch` re-sent the password to the `Location` of a 307/308, even an `http://` one.
- Added `SECURITY.md` (private reporting through GitHub).
- Deleted the merged branches `chore/add-ci-workflow` and `claude/mcp-desktop-plugin-b03073`.

### Decisions

- Kept `servicedesk.isw.net.au` and the iTop version in the docs for now. Whether to replace them before going public is open.

### Next Steps

- Choose a license (now `UNLICENSED`, no LICENSE file).
- Repo admin: set default workflow permissions to read, stop Actions from approving PRs, require SHA pinning, and require approval for external contributors' workflow runs.
- Repo admin: turn on secret scanning, push protection, Dependabot alerts, and private vulnerability reporting (`SECURITY.md` depends on it).
- Decide on the iTop hostname and version in the README, `.env.example` and `mcpb/manifest.json`, and on the ticket ref in PR #8's text.

## 2026-11-20

Added the Claude Desktop extension (`.mcpb`), packed in CI and attached to releases, and automated releases with release-please plus a PR title check.

## 2026-11-19

Fixed `itop_add_log` permission errors: writes now go to the object's real class, and the login latch fires only on login rejections. Added `pnpm test`.
