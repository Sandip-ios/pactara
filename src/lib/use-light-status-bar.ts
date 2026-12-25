import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";

/** Light status bar icons while a dark screen is up (phone app only); the usual dark icons return when it closes, or while `on` is false (a light screen inside a dark flow). */
export function useLightStatusBar(on = true) {
  useEffect(() => {
    if (!on || !Capacitor.isNativePlatform()) return;
    void import("@capacitor/status-bar").then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Dark })).catch(() => {});
    return () => { void import("@capacitor/status-bar").then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Light })).catch(() => {}); };
  }, [on]);
}
