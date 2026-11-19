#!/usr/bin/env node

// Dynamic imports so `set-password` does not load config.ts, which reads the keystore at import.
const command = process.argv[2];
if (command === "set-password") {
  const { runSetPassword } = await import("./set-password.js");
  await runSetPassword();
} else {
  const { startServer } = await import("./server.js");
  await startServer();
}
