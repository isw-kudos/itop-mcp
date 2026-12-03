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

- Finish the "before the repo goes public" checklist in PR #18.

## 2026-11-20

Added the Claude Desktop extension (`.mcpb`), packed in CI and attached to releases, and automated releases with release-please plus a PR title check.

## 2026-11-19

Fixed `itop_add_log` permission errors: writes now go to the object's real class, and the login latch fires only on login rejections. Added `pnpm test`.
