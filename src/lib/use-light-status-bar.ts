import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";

let wanted = 0;
/** A dark screen is up right now: the app's start-up styling must not switch the icons back to dark. */
export const lightStatusBarWanted = () => wanted > 0;

/** Light status bar icons while a dark screen is up (phone app only); the usual dark icons return when it closes, or while `on` is false (a light screen inside a dark flow). */
export function useLightStatusBar(on = true) {
  useEffect(() => {
    if (!on || !Capacitor.isNativePlatform()) return;
    wanted += 1;
    void import("@capacitor/status-bar").then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Dark })).catch(() => {});
    return () => {
      wanted -= 1;
      void import("@capacitor/status-bar").then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Light })).catch(() => {});
    };
  }, [on]);
}
