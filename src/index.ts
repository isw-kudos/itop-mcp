#!/usr/bin/env node

// Dynamic imports so `set-password` does not load config.ts, which reads the keystore at import.
const command = process.argv[2];
try {
  if (command === "set-password") {
    const { runSetPassword } = await import("./set-password.js");
    await runSetPassword();
  } else {
    const { startServer } = await import("./server.js");
    await startServer();
  }
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
}
