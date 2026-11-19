import { execFileSync } from "node:child_process";

import { z } from "zod";

const KEYCHAIN_SERVICE = "itop-mcp";

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const zEnv = z.object({
  ITOP_URL: z.url({ protocol: /^https?$/ }),
  ITOP_USER: z.string().min(1),
  ITOP_PASSWORD: z.string().min(1).optional(),
});

// Keychain lookup keeps the password out of MCP config files, which are plain JSON on disk.
function readKeychainPassword(account: string): string {
  try {
    return execFileSync(
      "security",
      ["find-generic-password", "-s", KEYCHAIN_SERVICE, "-a", account, "-w"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
  } catch {
    throw new ConfigError(
      `ITOP_PASSWORD is not set and no Keychain item was found (service "${KEYCHAIN_SERVICE}", account "${account}").`,
    );
  }
}

const env = zEnv.parse(process.env);

export const config = Object.freeze({
  restUrl: new URL(
    "webservices/rest.php",
    `${env.ITOP_URL.replace(/\/+$/, "")}/`,
  ).toString(),
  user: env.ITOP_USER,
  password: env.ITOP_PASSWORD ?? readKeychainPassword(env.ITOP_USER),
});
