import { describe, expect, it, vi, beforeEach } from "vitest";
import { backStep } from "../back-target";

const h = vi.hoisted(() => ({ canGoBack: vi.fn(), back: vi.fn(), navigate: vi.fn() }));
vi.mock("react", () => ({ useCallback: <T>(fn: T) => fn, useRef: <T>(v: T) => ({ current: v }) }));
vi.mock("@tanstack/react-router", () => ({
  useRouter: () => ({ history: { canGoBack: h.canGoBack, back: h.back } }),
  useNavigate: () => h.navigate,
}));
import { useBack } from "../use-back";

describe("backStep", () => {
  it("goes back through history when there is a previous screen", () =>
    expect(backStep(true)).toBe("history"));
  it("goes to the fallback when there is none", () => expect(backStep(false)).toBe("fallback"));
});

describe("useBack", () => {
  beforeEach(() => {
    h.canGoBack.mockReset();
    h.back.mockReset();
    h.navigate.mockReset();
  });

  it("previous screen: steps back and never navigates", () => {
    h.canGoBack.mockReturnValue(true);
    useBack({ to: "/profile" })();
    expect(h.back).toHaveBeenCalledTimes(1);
    expect(h.navigate).not.toHaveBeenCalled();
  });

  it("no previous screen: replaces with the fallback and never steps back", () => {
    h.canGoBack.mockReturnValue(false);
    useBack({ to: "/crews/$groupId", params: { groupId: "g1" } })();
    expect(h.back).not.toHaveBeenCalled();
    expect(h.navigate).toHaveBeenCalledWith({
      to: "/crews/$groupId",
      params: { groupId: "g1" },
      replace: true,
    });
  });

  it("checks the router when tapped, not when the screen opened", () => {
    h.canGoBack.mockReturnValue(true);
    const back = useBack({ to: "/profile" });
    h.canGoBack.mockReturnValue(false);
    back();
    expect(h.back).not.toHaveBeenCalled();
    expect(h.navigate).toHaveBeenCalledWith({ to: "/profile", replace: true });
  });
});
