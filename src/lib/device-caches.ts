import { supabase } from "@/integrations/supabase/client";
import { clearDeviceLibrary } from "@/lib/exercise-library-device";
import { forgetLaunchHint } from "@/lib/launch-hint";

/** Signing out removes what the launch keeps on the device for that account. Returns the unsubscribe. */
export function clearDeviceCachesOnSignOut(): () => void {
  let lastUser: string | null = null;
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (session?.user) lastUser = session.user.id;
    if (event !== "SIGNED_OUT") return;
    clearDeviceLibrary();
    if (lastUser) forgetLaunchHint(lastUser);
    lastUser = null;
  });
  return () => data.subscription.unsubscribe();
}
