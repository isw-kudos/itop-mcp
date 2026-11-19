import { Entry } from "@napi-rs/keyring";

// Service name the password is stored under in the OS keystore (macOS Keychain,
// Windows Credential Manager, Linux Secret Service). The account is the iTop login.
export const KEYCHAIN_SERVICE = "itop-mcp";

export function readStoredPassword(account: string): string | null {
  return new Entry(KEYCHAIN_SERVICE, account).getPassword();
}

export function storePassword(account: string, password: string): void {
  new Entry(KEYCHAIN_SERVICE, account).setPassword(password);
}
