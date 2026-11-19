import { createInterface } from "node:readline";
import { Writable } from "node:stream";

import { KEYCHAIN_SERVICE, storePassword } from "./keyring.js";

async function readPiped(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks)
    .toString("utf8")
    .replace(/\r?\n$/, "");
}

async function readHidden(prompt: string): Promise<string> {
  // Swallow readline's echo so the typed password never appears on screen.
  const muted = new Writable({ write: (_chunk, _enc, done) => done() });
  process.stderr.write(prompt);
  const rl = createInterface({
    input: process.stdin,
    output: muted,
    terminal: true,
  });
  rl.on("SIGINT", () => rl.close());
  try {
    return await new Promise<string>((resolve, reject) => {
      rl.question("", resolve);
      // Ctrl-C / Ctrl-D close the stream without an answer.
      rl.on("close", () => reject(new Error("Cancelled; nothing was stored.")));
    });
  } finally {
    rl.close();
    process.stderr.write("\n");
  }
}

export async function runSetPassword(): Promise<void> {
  const account = process.argv[3] ?? process.env.ITOP_USER;
  if (!account || account.startsWith("-")) {
    throw new Error(
      "Usage: itop-mcp set-password <itop-login>  (or set ITOP_USER in the environment)",
    );
  }
  const password = process.stdin.isTTY
    ? await readHidden(
        `Password for "${account}" (service "${KEYCHAIN_SERVICE}"): `,
      )
    : await readPiped();
  if (!password) {
    throw new Error("No password supplied; nothing was stored.");
  }
  storePassword(account, password);
  process.stderr.write(
    `Stored the password for "${account}" (service "${KEYCHAIN_SERVICE}").\n`,
  );
}
