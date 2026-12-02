import { z } from "zod";

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const zEnv = z.object({
  // https only: every REST call sends the password in the request body.
  ITOP_URL: z.url({
    protocol: /^https$/,
    error: "ITOP_URL must be an https:// URL",
  }),
  ITOP_USER: z.string().min(1),
  ITOP_PASSWORD: z.string().min(1).optional(),
});

// The OS keystore keeps the password out of MCP config files, which are plain JSON on disk.
// Imported lazily: the Claude Desktop extension passes the password in the environment and
// may hold no keyring binary for the user's platform, so loading it eagerly could crash.
async function resolvePassword(account: string): Promise<string> {
  const { KEYCHAIN_SERVICE, readStoredPassword } = await import("./keyring.js");
  let stored: string | null;
  try {
    stored = readStoredPassword(account);
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new ConfigError(
      `Could not read the OS keystore for "${account}" (service "${KEYCHAIN_SERVICE}"): ${reason}`,
    );
  }
  if (!stored) {
    throw new ConfigError(
      `No password stored for "${account}" (service "${KEYCHAIN_SERVICE}"). Store one with: node ${process.argv[1]} set-password "${account}"`,
    );
  }
  return stored;
}

const env = zEnv.parse(process.env);

export const config = Object.freeze({
  restUrl: new URL(
    "webservices/rest.php",
    `${env.ITOP_URL.replace(/\/+$/, "")}/`,
  ).toString(),
  user: env.ITOP_USER,
  password: env.ITOP_PASSWORD ?? (await resolvePassword(env.ITOP_USER)),
});
