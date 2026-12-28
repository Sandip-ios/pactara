import { createClient } from "@supabase/supabase-js";

/**
 * The quiz's own sign-in, kept in memory only: the web browser never stays
 * signed in, and someone already signed in to Pactara here is left alone.
 */
function make() {
  const url = import.meta.env["VITE_SUPABASE_URL"] as string;
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string;
  return createClient(url, key, {
    // The new keys are not bearer tokens (same rule as the app's client).
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "pactara-quiz-auth" },
  });
}
let client: ReturnType<typeof make> | null = null;
export const quizAuth = () => (client ??= make()).auth;
export async function quizToken(): Promise<string> {
  const { data } = await quizAuth().getSession();
  if (!data.session) throw new Error("Please log in again");
  return data.session.access_token;
}
export async function endQuizSession(): Promise<void> {
  try { await quizAuth().signOut({ scope: "local" }); } catch { /* it was only in memory */ }
  client = null;
}
export const tooManyTries = (e: unknown) => {
  const x = e as { status?: number; code?: string } | null;
  return x?.status === 429 || /rate_limit/.test(x?.code ?? "");
};
