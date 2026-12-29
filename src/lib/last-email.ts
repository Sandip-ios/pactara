/** The email this device last logged in (or signed up) with. Its presence is how a cold launch tells a returning member from someone new. */
const KEY = "last-email";

export function rememberLastEmail(email: string): void {
  try {
    localStorage.setItem(KEY, email);
  } catch {
    /* storage unavailable */
  }
}

/** False when nothing is stored, and when storage can't be read. */
export function hasLoggedInHere(): boolean {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}
