/**
 * The recipe screen's parts, shared by the meal plan's recipe page and the Discover wall's
 * recipe page (one recipe outside of any plan). What sits in the bottom bar, the swap notes
 * and Back are the caller's; everything a recipe shows is here.
 */
import { useState } from "react";
import { ChevronLeft, Sparkles } from "lucide-react";
import { NewStatBox } from "@/components/redesign/NewStatBox";
import { useOpenAtTop } from "@/lib/use-open-at-top";
import { recipePhotoUrl } from "@/lib/meal-plans/recipe-photos";
import type { MealRecipe } from "@/lib/meal-plans/types";
import { cap, fmtNum, mealEmoji } from "@/lib/meal-plans/plan-view";

const INK = "#1C1917";
const G700 = "#44403C";
const MUTED = "#78716C";
const PURPLE = "#7C3AED";
const PURPLE_TEXT = "#6D28D9";
const PAGE = "#F5F2EC";
const FONT = "Inter, system-ui, sans-serif";
const TOP = "calc(max(env(safe-area-inset-top), 44px) + 12px)";

export function Shell({ children }: { children: React.ReactNode }) {
  const ref = useOpenAtTop();
  return (
    <div
      ref={ref}
      className="fixed inset-0 overflow-y-auto overscroll-none"
      data-scroll-root
      style={{ background: PAGE, fontFamily: FONT, color: INK }}
    >
      {children}
    </div>
  );
}

export function Circle({
  label,
  children,
  onClick,
  stone,
}: {
  label: string;
  children: React.ReactNode;
  onClick?: () => void;
  stone?: boolean;
}) {
  const style = stone
    ? { background: "#F0EDE9", color: INK }
    : { background: "rgba(255,255,255,.82)", color: INK, backdropFilter: "blur(8px)" };
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center rounded-full"
      style={style}
    >
      {children}
    </button>
  );
}

export function Chip({ children, tone }: { children: React.ReactNode; tone?: "purple" }) {
  return (
    <span
      className="rounded-full px-2.5 py-1 text-[12px] font-semibold"
      style={
        tone
          ? { background: "#EDE9FE", color: PURPLE_TEXT }
          : { background: "#F0EDE8", color: G700 }
      }
    >
      {children}
    </span>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="mx-1 mt-3 text-[12px] font-extrabold uppercase tracking-[0.5px]"
      style={{ color: MUTED }}
    >
      {children}
    </span>
  );
}

export function Tile({ name, size = 44 }: { name: string; size?: number }) {
  const t = mealEmoji(name);
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[12px]"
      style={{ width: size, height: size, background: t.tint, fontSize: size * 0.5 }}
      aria-hidden
    >
      {t.emoji}
    </span>
  );
}

function RecipePhoto({
  slug,
  name,
  url: given,
}: {
  slug: string;
  name: string;
  url?: string | undefined;
}) {
  const url = given ?? recipePhotoUrl(slug);
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <Tile name={name} size={88} />;
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      width={720}
      height={720}
      onError={() => setFailed(true)}
      className="aspect-square w-full max-w-[300px] rounded-[24px] object-cover"
      style={{ background: "#1C1917" }}
    />
  );
}

export function Tag({ children, swapped }: { children: React.ReactNode; swapped?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold"
      style={
        swapped
          ? { background: "#EDE9FE", color: PURPLE_TEXT }
          : { background: "#F0EDE8", color: G700 }
      }
    >
      {swapped && <Sparkles size={11} aria-hidden />}
      {children}
    </span>
  );
}

export function MacroGrid({ items }: { items: { value: string; label: string }[] }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {items.map((m) => (
        <NewStatBox key={m.label} value={m.value} label={m.label} />
      ))}
    </div>
  );
}

export function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-20 bg-white px-4 pt-3"
      style={{
        borderTop: "1px solid #ECE8E1",
        paddingBottom: "max(16px, env(safe-area-inset-bottom))",
      }}
    >
      {children}
    </div>
  );
}

function servingsText(r: MealRecipe) {
  const base = `${r.servings} serving${r.servings === 1 ? "" : "s"}`;
  return r.servings_note ? `${base} · ${r.servings_note}` : base;
}

export function RecipeView({
  recipe: r,
  canSeeNutrition,
  onBack,
  banners = [],
  swapFor,
  hiddenNotes,
  bottom,
  photoUrl,
}: {
  recipe: MealRecipe;
  /** From canSeeNutrition on the server: false for under 18, whose recipe arrives without numbers. */
  canSeeNutrition: boolean;
  onBack: () => void;
  /** Lines for the purple note at the top (a plan's automatic swaps). */
  banners?: string[];
  /** A plan's swap for one ingredient line, or null. */
  swapFor?: ((ingredient: string) => string | null) | undefined;
  /** Notes already said in a banner. */
  hiddenNotes?: Set<number>;
  /** What sits in the bar at the bottom ("Mark as eaten", "Save to my meals"). */
  bottom?: React.ReactNode;
  /** A smaller copy of the photo to show instead of the full one. */
  photoUrl?: string;
}) {
  const net = r.net_carbs_g != null;
  const notes = r.notes.filter((_, i) => !hiddenNotes?.has(i));
  return (
    <Shell>
      <div className="bg-white px-4 pb-5" style={{ paddingTop: TOP }}>
        <Circle label="Back" stone onClick={onBack}>
          <ChevronLeft size={24} />
        </Circle>
        {banners.length > 0 && (
          <div
            className="mt-3 flex items-start gap-2 rounded-[12px] px-3 py-2 text-[13px] leading-snug"
            style={{ background: "#F3EEFF", color: "#3B0764" }}
          >
            <Sparkles
              size={15}
              className="mt-[2px] shrink-0"
              style={{ color: PURPLE }}
              aria-hidden
            />
            <span className="flex flex-col gap-1">
              {banners.map((b) => (
                <span key={b}>{b}</span>
              ))}
            </span>
          </div>
        )}
        <div className="mt-4 flex flex-col items-center gap-3 text-center">
          <RecipePhoto slug={r.slug} name={r.name} url={photoUrl} />
          <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.4px]">{r.name}</h1>
          <div className="flex flex-wrap justify-center gap-1.5">
            <Chip>{cap(r.meal)}</Chip>
            <Chip>{r.time}</Chip>
            <Chip>{servingsText(r)}</Chip>
          </div>
        </div>
        {canSeeNutrition && (
          <div className="mt-4">
            <MacroGrid
              items={[
                { value: fmtNum(r.kcal ?? 0), label: "cal" },
                { value: `${r.protein_g} g`, label: "protein" },
                {
                  value: `${net ? r.net_carbs_g : r.carbs_g} g`,
                  label: net ? "net carbs" : "carbs",
                },
                { value: `${r.fat_g} g`, label: "fat" },
              ]}
            />
            {banners.length > 0 && (
              <p className="mt-2 text-center text-[12px]" style={{ color: MUTED }}>
                Numbers are for the original recipe. Swaps change them a little.
              </p>
            )}
          </div>
        )}
      </div>

      <div
        className="flex flex-col gap-2.5 px-4 pt-2"
        style={{
          paddingBottom: bottom
            ? "calc(max(16px, env(safe-area-inset-bottom)) + 100px)"
            : "max(32px, env(safe-area-inset-bottom))",
        }}
      >
        <Label>Ingredients</Label>
        <div className="overflow-hidden rounded-[18px] bg-white">
          {r.ingredients.map((ing, i) => (
            <div
              key={i}
              className="flex items-start gap-3 px-3.5 py-3"
              style={{ borderTop: i ? "1px solid #F0EDE9" : undefined }}
            >
              <span
                className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: "#A8A29E" }}
                aria-hidden
              />
              {(() => {
                const swap = swapFor ? swapFor(ing) : null;
                if (!swap)
                  return <span className="min-w-0 flex-1 text-[15px] leading-snug">{ing}</span>;
                return (
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] leading-snug">
                      <span className="line-through" style={{ color: "#A8A29E" }}>
                        {ing}
                      </span>
                      <Tag swapped>Swapped</Tag>
                    </span>
                    <span
                      className="mt-0.5 block text-[12px] leading-snug"
                      style={{ color: PURPLE_TEXT }}
                    >{`Swap: ${swap}`}</span>
                  </span>
                );
              })()}
            </div>
          ))}
        </div>

        <Label>Steps</Label>
        <div className="flex flex-col gap-4 rounded-[18px] bg-white p-3.5">
          {r.steps.map((s, i) => (
            <div key={i} className="flex items-start gap-3">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold"
                style={{ background: "#F0EDE8", color: G700 }}
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 pt-[3px] text-[15px] leading-[1.45]">{s}</span>
            </div>
          ))}
        </div>

        {notes.length > 0 && (
          <>
            <Label>Notes</Label>
            <div className="overflow-hidden rounded-[18px] bg-white">
              {notes.map((n, i) => (
                <p
                  key={i}
                  className="px-3.5 py-3 text-[15px] leading-[1.45]"
                  style={{ borderTop: i ? "1px solid #F0EDE9" : undefined }}
                >
                  {n.label && <strong className="font-bold">{`${n.label}: `}</strong>}
                  {n.label ? n.text : cap(n.text)}
                </p>
              ))}
            </div>
          </>
        )}
      </div>
      {bottom && <BottomBar>{bottom}</BottomBar>}
    </Shell>
  );
}
