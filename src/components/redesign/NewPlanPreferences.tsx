import { useBack } from "@/lib/use-back";
import { useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NewSheetChevron, NewSheetRow } from "@/components/redesign/NewSheet";
import { usePlanAnswers } from "@/hooks/use-meal-plans";
import { useOpenAtTop } from "@/lib/use-open-at-top";
import { preferenceGroups } from "@/lib/plan-preferences";

/** Plan preferences (new version, meal_plans_enabled): each row opens one quiz step in edit mode. */
export function NewPlanPreferences() {
  const navigate = useNavigate();
  const back = useBack({ to: "/account-settings" });
  const scroll = useOpenAtTop();
  const { data } = usePlanAnswers();
  const groups = data ? preferenceGroups(data.answers) : [];
  const open = (target: ReturnType<typeof preferenceGroups>[number]["rows"][number]["target"]) =>
    target.quiz === "workout"
      ? void navigate({ to: "/find-plan", search: { ...target.search, step: target.step, edit: 1 } })
      : void navigate({ to: "/find-meal-plan", search: { step: target.step, edit: 1, ...(target.step === 1 && data?.answers.meal_goal ? { goal: data.answers.meal_goal } : {}) } });
  return (
    <div ref={scroll} data-scroll-root className="redesign-step3 new-profile-page fixed inset-0 overflow-y-auto overscroll-none pb-[max(24px,env(safe-area-inset-bottom))] font-[Inter,system-ui,sans-serif]">
      <header className="new-profile-header pt-new-top">
        <div className="new-profile-header-row">
          <Button variant="ghost" className="new-profile-menu-button" aria-label="Back" onClick={back}>
            <ChevronLeft size={22} />
          </Button>
          <h1 className="!overflow-visible !text-clip whitespace-nowrap leading-tight">Plan preferences</h1>
          <span className="new-profile-header-spacer" />
        </div>
      </header>
      {groups.map((group) => (
        <section key={group.label} className="mt-5">
          <h2 className="mb-2 px-5 text-[12px] font-extrabold text-[var(--new-disabled-text)]">{group.label}</h2>
          <div className="bg-[var(--new-white)] px-5">
            {group.rows.map((row) => (
              <NewSheetRow
                key={row.title}
                title={row.title}
                simple
                onClick={() => open(row.target)}
                className="min-h-[52px] !h-auto"
                titleClassName="!text-[15px]"
                trailing={
                  <>
                    <span className="max-w-[48%] text-right text-[14px] font-normal leading-snug text-[var(--new-muted)]">{row.value}</span>
                    <NewSheetChevron />
                  </>
                }
              />
            ))}
          </div>
        </section>
      ))}
      {data && <p className="mx-5 mt-5 text-center text-[13px] leading-snug text-[var(--new-muted)]">Your plan picks update when you change these.</p>}
    </div>
  );
}
