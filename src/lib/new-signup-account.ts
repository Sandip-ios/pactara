import type { SupabaseClient } from "@supabase/supabase-js";

/** Makes the account and signs it in: the one way the new signup and the public quiz create one. Throws the sign-up service's own error. */
export async function createEmailAccount(auth: SupabaseClient["auth"], input: { email: string; password: string; data: Record<string, string> }): Promise<void> {
  if (typeof navigator !== "undefined" && !navigator.onLine) throw Object.assign(new Error("offline"), { name: "AuthRetryableFetchError" });
  const { email, password } = input;
  const { data, error } = await auth.signUp({ email, password, options: { data: input.data } });
  if (error) throw error;
  if (!data.session) {
    const signIn = await auth.signInWithPassword({ email, password });
    if (signIn.error) throw signIn.error;
  }
}
