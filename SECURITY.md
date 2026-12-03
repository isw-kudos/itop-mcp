# Security policy

## Report a vulnerability

Do not open a public issue for a security problem.

Report it privately: go to the repository's **Security** tab and click **Report a vulnerability**. Give the steps to reproduce the problem, the affected version, and the effect.

We reply to reports, but we do not give a response time.

## Supported versions

We fix security problems only in the latest release.

## Scope

This server runs on your computer and calls your iTop instance with your iTop credentials. In scope:

- The server can leak the iTop password (logs, errors, files on disk).
- A tool can do an action in iTop that its input does not ask for.
- The server accepts input that it must reject.

Out of scope: vulnerabilities in iTop. Report those to the iTop project.
