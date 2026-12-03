# itop-mcp

A stdio MCP server for the ISW iTop service desk (iTop 2.7.1). It calls the iTop REST API at `/webservices/rest.php`.

## Tools

| Tool                       | Writes | What it does                                                   |
| -------------------------- | ------ | -------------------------------------------------------------- |
| `itop_my_tickets`          | no     | Open tickets where you are the agent or the caller             |
| `itop_get_ticket`          | no     | One ticket by ref (`R-000123`) or id, with all fields and logs |
| `itop_search`              | no     | Any OQL query, with chosen output fields                       |
| `itop_add_log`             | append | Add a private (default) or public log entry                    |
| `itop_apply_stimulus`      | yes    | Assign, resolve, close, reopen and other lifecycle steps       |
| `itop_create_user_request` | yes    | Create a UserRequest                                           |
| `itop_update`              | yes    | Set fields on any object                                       |

## Access

The iTop account must have the **REST Services User** profile. Ask an iTop administrator to add it: Admin Tools > User Accounts > open the user > Modify > Profiles > add **REST Services User**. See the iTop docs: [REST/JSON services](https://www.itophub.io/wiki/page?id=2_7_0:advancedtopics:rest_json) and [user accounts and profiles](https://www.itophub.io/wiki/page?id=2_7_0:admin:managing_user_accounts).

LDAP accounts work: iTop checks the password with an LDAP bind. The password is then your domain password, so update the stored password when it changes (re-run step 2 below). After the first rejected login (iTop error code 1, or HTTP 401/403) the server stops calling iTop until it is restarted. This limits a stale password to one failed login. A missing REST Services User profile also returns code 1 and stops the server the same way. A write that the account's profiles do not allow also returns code 1, but it does not stop the server.

The write tools need write rights on the object's class, for example **Support Agent** for UserRequest. iTop checks rights on the class that the request's key searches, so the server first reads the object and then sends the write to its real class (UserRequest, Incident), not to the parent class Ticket. Because of this read, `itop_update` and `itop_add_log` also need read rights on the class you give.

## Claude Desktop (Chat and Cowork)

Claude Desktop does not read Claude Code's MCP config. Install the server there as a Desktop extension:

1. Download `itop.mcpb` from the [latest release](https://github.com/isw-kudos/itop-mcp/releases/latest), or build it with `pnpm install && pnpm pack:mcpb` (output: `build/itop.mcpb`).
2. Double-click `itop.mcpb`, or drag it onto Claude Desktop > Settings > Extensions.
3. Enter your iTop login and password. The URL defaults to `https://servicedesk.isw.net.au`.

Desktop runs the extension with its built-in Node.js, so no other install is needed. The extension takes the password from Desktop's settings, not from the OS keystore. To change the password, open Settings > Extensions > iTop service desk. To update, install the `.mcpb` from a newer release.

## Setup (Claude Code)

1. Build:

   ```bash
   pnpm install && pnpm build
   ```

2. Store the password in the OS keystore. One command, same on macOS, Windows and Linux (prompts for the password, nothing is echoed):

   ```bash
   node dist/index.js set-password <itop-login>
   ```

   The password goes into the macOS Keychain, Windows Credential Manager, or the Linux Secret Service, under the service name `itop-mcp`. On Linux this needs a running Secret Service provider (GNOME Keyring or KWallet). Re-run this command to change the stored password.

   On macOS, store the password with this command even if an entry already exists from an older `security add-generic-password` call: a Keychain item created by the `security` tool can trigger an access prompt when `node` first reads it, which stalls a headless launch. Storing it through `set-password` grants `node` access up front.

3. Register the server with Claude Code:

   ```bash
   claude mcp add itop --scope user -e ITOP_URL=https://servicedesk.isw.net.au -e ITOP_USER=<itop-login> -- node /absolute/path/to/itop-mcp/dist/index.js
   ```

To store the password without an interactive prompt (for example in a script), pipe it in — mind your shell history:

```bash
printf '%s' "$ITOP_PW" | node dist/index.js set-password <itop-login>
```

`ITOP_URL` must be an `https://` URL, because the server sends the password with every call. The server also does not follow redirects. `ITOP_PASSWORD` in the environment overrides the keystore if set. See `.env.example` for all settings.

## Development

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm format
pnpm pack:mcpb
```

## Release

Versioning is [release-please](https://github.com/googleapis/release-please) (`release-please-config.json`, `release-type: node`):

1. PRs are squash-merged with the PR title as the commit message, so each PR **title** must be a Conventional Commit (`feat: ...`, `fix(config): ...`). The `PR Title` check enforces it, and `main` requires it and `check` to pass. `feat` bumps the minor version and `fix` the patch. While the version is `0.x`, a breaking change (`feat!:`) bumps the minor. `chore`, `ci` and `docs` cut no release. The first release is `v0.1.0` (`initial-version`).
2. release-please keeps one release PR open on `main`. Merging it bumps `package.json` and the version in `src/server.ts`, updates `CHANGELOG.md`, tags `vX.Y.Z`, and creates the GitHub release.
3. The tag push runs `release.yml`, which builds `itop.mcpb` and attaches it to that release.

release-please runs as the org's HUDDO_DEVOPS GitHub App, because tags and PRs made with `GITHUB_TOKEN` trigger no workflows. It needs the `HUDDO_DEVOPS_GITHUB_APP_ID` variable and the `HUDDO_DEVOPS_GITHUB_APP_PRIVATE_KEY` secret. Both are org-level and shared only with selected repos, so this repo must be on their list.

Biome does not check `CHANGELOG.md` or `.release-please-manifest.json`: release-please writes them in its own format.

## License

[Apache License 2.0](LICENSE).
