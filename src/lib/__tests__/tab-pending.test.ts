import { describe, expect, it } from "vitest";
import { HOME_WARM_WAVES, PENDING_TAB_ROOTS, TAB_PENDING_DELAY_MS, pendingTabRoot } from "@/lib/tab-pending";
import { BOTTOM_NAV_ROOTS } from "@/lib/bottom-nav-visibility";

describe("a tapped bottom tab is never silent", () => {
  it("shows the tapped tab's loading state while Home is still the screen on show", () => {
    expect(pendingTabRoot({ target: "/crews", shown: "/home", version: "new" })).toBe("/crews");
    expect(pendingTabRoot({ target: "/profile", shown: "/home", version: "new" })).toBe("/profile");
    expect(pendingTabRoot({ target: "/crews/", shown: "/groups", version: "new" })).toBe("/crews");
  });

  it("shows nothing once the tab itself is on screen, or when only its section changes", () => {
    expect(pendingTabRoot({ target: "/crews", shown: "/crews", version: "new" })).toBeNull();
    expect(pendingTabRoot({ target: "/profile", shown: "/profile/", version: "new" })).toBeNull();
  });

  it("leaves the launch, other screens and classic members alone", () => {
    expect(pendingTabRoot({ target: "/crews", shown: undefined, version: "new" })).toBeNull();
    expect(pendingTabRoot({ target: "/crews/abc", shown: "/crews", version: "new" })).toBeNull();
    expect(pendingTabRoot({ target: "/profile/edit", shown: "/profile", version: "new" })).toBeNull();
    expect(pendingTabRoot({ target: "/home", shown: "/crews", version: "new" })).toBeNull();
    expect(pendingTabRoot({ target: "/profile", shown: "/home", version: "classic" })).toBeNull();
  });

  it("shows within about 200 ms of the tap", () => {
    expect(TAB_PENDING_DELAY_MS).toBeGreaterThan(0);
    expect(TAB_PENDING_DELAY_MS).toBeLessThanOrEqual(200);
  });
});

describe("Home warms every tab the bottom bar opens", () => {
  const warmed = HOME_WARM_WAVES.flat() as readonly string[];

  it("covers Discover, Crews and Profile, so the first tap needs no download", () => {
    // The bar's tabs: Home itself, Discover (/groups), Crews and Profile.
    for (const tab of ["/groups", "/crews", "/profile"]) {
      expect(warmed, tab).toContain(tab);
      expect(BOTTOM_NAV_ROOTS as readonly string[], tab).toContain(tab);
    }
  });

  it("warms the header destinations first, the tabs with a loading state after", () => {
    expect(HOME_WARM_WAVES[0]).toEqual(["/groups", "/activity"]);
    for (const tab of PENDING_TAB_ROOTS) expect(warmed).toContain(tab);
  });
});
