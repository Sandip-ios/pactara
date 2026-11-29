import { beforeEach, describe, expect, it, vi } from "vitest";

const navigate = vi.fn();
const start = vi.fn();
let flag = { enabled: true, ready: true };
vi.mock("react", () => ({ useEffect: (fn: () => void) => fn() }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@/hooks/use-meal-plans", () => ({ useMealPlansFlag: () => flag }));
vi.mock("@/lib/meal-plans/meal-plan-page.functions", () => ({ startMyMealPlan: start }));

describe("useOpenSharedMealPlan", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
    navigate.mockClear(); start.mockClear(); flag = { enabled: true, ready: true };
  });

  it("opens the plan page once and never starts the plan", async () => {
    const { setPendingSharedMealPlan } = await import("../pending-shared-meal-plan");
    const { useOpenSharedMealPlan } = await import("@/components/plans/useOpenSharedMealPlan");
    setPendingSharedMealPlan("classic-lean");
    useOpenSharedMealPlan();
    useOpenSharedMealPlan();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith({ to: "/meal-plans/$slug", params: { slug: "classic-lean" } });
    expect(start).not.toHaveBeenCalled();
  });

  it("waits for the switch, then drops the link when meal plans are off", async () => {
    const { setPendingSharedMealPlan, takePendingSharedMealPlan } = await import("../pending-shared-meal-plan");
    const { useOpenSharedMealPlan } = await import("@/components/plans/useOpenSharedMealPlan");
    setPendingSharedMealPlan("classic-lean");
    flag = { enabled: false, ready: false };
    useOpenSharedMealPlan();
    flag = { enabled: false, ready: true };
    useOpenSharedMealPlan();
    expect(navigate).not.toHaveBeenCalled();
    expect(takePendingSharedMealPlan()).toBeNull();
  });
});
