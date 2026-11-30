import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CircleX } from "lucide-react";
import { endMyMealPlan } from "@/lib/meal-plans/meal-plan-page.functions";
import type { MealPlanPage } from "@/lib/meal-plans/meal-plan-page.server";
import { NewConfirm } from "./NewConfirm";
import { NewSheetMenuIcon, NewSheetRow } from "./NewSheet";
import { newToastApi } from "./new-toast";

/** Every query that reads the member's current meal plan. */
const CURRENT_MEAL_PLAN_KEYS = [["profile-meal-plans"], ["today-meal"], ["meal-plan-eaten"], ["get-started"], ["meal-discover"], ["meal-plans"]];

/** Destructive "End plan" row for meal plan option sheets (divider above, like the workout plan menu). */
export function EndMealPlanRow({ onClick, className, menuIcon = false }: { onClick: () => void; className?: string; menuIcon?: boolean }) {
  if (menuIcon) return <NewSheetRow simple destructive title="End plan" leading={<NewSheetMenuIcon><CircleX className="text-[var(--new-destructive)]" /></NewSheetMenuIcon>} onClick={onClick} />;
  return <>
    <div className="h-px" style={{ background: "#F0EDE9" }} />
    <NewSheetRow simple destructive className={className} leading={<CircleX className="text-[var(--new-destructive)]" />} title="End plan" onClick={onClick} />
  </>;
}

/** Shared confirm + end logic for the meal plan page and the profile Meals tab. */
export function EndMealPlanConfirm({ open, onOpenChange, slug, name, week, weeks }: {
  open: boolean; onOpenChange: (open: boolean) => void; slug: string; name: string; week: number; weeks: number;
}) {
  const qc = useQueryClient();
  const end = useServerFn(endMyMealPlan);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await end({ data: { slug } });
      qc.setQueryData<MealPlanPage | null>(["meal-plan-page", slug], (p) => (p ? { ...p, startedOn: null, startedAt: null } : p));
      void qc.invalidateQueries({ queryKey: ["meal-plan-page", slug] });
      for (const queryKey of CURRENT_MEAL_PLAN_KEYS) void qc.invalidateQueries({ queryKey });
      onOpenChange(false);
      newToastApi.success(`You ended ${name}`);
    } catch {
      setError("Couldn't end the plan. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  return <NewConfirm
    open={open}
    onOpenChange={(v) => { if (!v) setError(null); onOpenChange(v); }}
    title={`End ${name}?`}
    subtitle={`You're on week ${week} of ${weeks}. Meals you ticked stay in your history. You can start it again any time.`}
    action="End plan"
    cancelLabel="Keep going"
    busy={busy}
    error={error}
    onConfirm={() => void confirm()}
  />;
}
