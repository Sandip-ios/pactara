import { parseSetupSaved, type SetupOptions, type SetupSaved } from "./plan-setup-flow";

/** Plan setup answers kept on the device per account, so closing the app reopens on the same question. */
const key = (account: string) => `plan-setup:${account}`;

export function readSetupSaved(account: string, o: SetupOptions): SetupSaved | null {
  try {
    const raw = localStorage.getItem(key(account));
    return raw ? parseSetupSaved(JSON.parse(raw), o) : null;
  } catch {
    return null;
  }
}
export function writeSetupSaved(account: string, state: SetupSaved) {
  try { localStorage.setItem(key(account), JSON.stringify(state)); } catch { /* storage unavailable */ }
}
export function clearSetupSaved(account: string) {
  try { localStorage.removeItem(key(account)); } catch { /* storage unavailable */ }
}
