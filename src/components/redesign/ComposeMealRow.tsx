import type { ReactNode } from "react";
import { ChevronRight, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fullMealLine, type Meal } from "@/lib/meals";
import { ComposeAttachmentCard } from "./post/ComposeAttachmentCard";

/** The meal attachment row shared by Post and Check-in compose. */
export function ComposeMealRow({ meal, onAdd, onRemove, children }: {
  meal?: Meal | null;
  onAdd?: () => void;
  onRemove?: () => void;
  children?: ReactNode;
}) {
  return <section className="mx-4 mt-3 rounded-[20px] bg-[var(--new-white)] px-4">
    {meal ? <div className="py-2.5">
      <ComposeAttachmentCard kind="meal" title={meal.name} line={fullMealLine(meal.snapshot)} onChange={onAdd} onRemove={onRemove} />
    </div> : <Button variant="ghost" className="h-auto w-full justify-start gap-3 rounded-none px-0 py-3.5 text-[15px] font-semibold hover:bg-transparent" onClick={onAdd}>
      <Utensils className="!size-5 text-[var(--new-ink-deep)]" />
      <span className="flex-1 text-left">Add a meal</span>
      <ChevronRight className="!size-4 text-[var(--new-chevron)]" />
    </Button>}
    {children}
  </section>;
}
