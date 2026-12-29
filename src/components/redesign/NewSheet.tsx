import type { ComponentProps, ReactNode } from "react";
import { Drawer as DrawerPrimitive } from "vaul";
import { Check, ChevronRight, X } from "lucide-react";
import { Drawer, DrawerPortal, DrawerOverlay, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CrewAvatarOverlap, type RedesignCrewAvatarMember } from "./CrewAvatars";
import { useSheetKeyboard } from "./use-sheet-keyboard";

/** All redesign sheets share this surface; classic DrawerContent stays untouched. `after:hidden` drops vaul's white filler, which would cover everything a long sheet scrolls to. */
export function NewSheet({ open, onOpenChange, title, subtitle, description, hideTitle = false, large = false, compact = false, compose = false, centerTitle = false, children, contentClassName, contentStyle, childrenClassName, repositionInputs = true, scrollBody = false, footer }: {
  /** Feed detail sheets: 16px sides, 30px bottom. */
  compact?: boolean;
  /** Compose canvas: 16px sides, 30px bottom and a 12px handle gap. */
  compose?: boolean;
  /** List sheets (Cheers): title centered under the handle. */
  centerTitle?: boolean;
  large?: boolean; open: boolean; onOpenChange: (open: boolean) => void; title: string; hideTitle?: boolean;
  subtitle?: string; description?: string; children: ReactNode;
  contentClassName?: string; contentStyle?: ComponentProps<typeof DrawerPrimitive.Content>['style']; childrenClassName?: string;
  repositionInputs?: boolean;
  /** Discover exercise sheets only: keep touch scrolling separate from handle dragging. */
  scrollBody?: boolean;
  footer?: ReactNode;
}) {
  // Vaul's own repositionInputs is always off: on iOS it lifted the sheet on top of the page pan.
  const keyboard = useSheetKeyboard(open && repositionInputs);
  const keyboardStyle = keyboard.layout.keyboardOpen ? {
    bottom: keyboard.layout.bottom,
    maxHeight: `calc(${keyboard.layout.visibleHeight}px - env(safe-area-inset-top) - 8px)`,
    // The home-indicator padding is behind the keyboard; give the room to the content.
    ...(!scrollBody && !contentClassName?.includes("pb-") ? { paddingBottom: 16 } : {}),
  } : undefined;
  const heading = <>
    <DrawerTitle className={hideTitle ? "sr-only" : (large ? "m-0 text-[22px]" : "m-0 text-[20px]") + " font-extrabold text-[var(--new-ink)] tracking-normal" + (centerTitle ? " text-center" : "")}>{title}</DrawerTitle>
    <DrawerDescription className={subtitle ? "mt-1 text-[14px] text-[var(--new-muted)]" : "sr-only"}>{subtitle ?? description ?? title}</DrawerDescription>
  </>;
  return <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false} handleOnly={scrollBody}>
    <DrawerPortal>
      <DrawerOverlay className="new-sheet bg-[var(--new-sheet-overlay)]" />
      {/* Outside the scrolling surface so its overflow cannot clip the fill below the sheet. */}
      {open && keyboard.layout.keyboardOpen && <div aria-hidden data-new-sheet-keyboard-fill data-keyboard-open="" className="new-sheet pointer-events-none fixed inset-x-0 bottom-0 z-[70] bg-[var(--new-white)]" style={{ height: keyboard.layout.bottom }} />}
      <DrawerPrimitive.Content ref={keyboard.ref} data-keyboard-open={keyboard.layout.keyboardOpen ? "" : undefined} style={keyboardStyle ? { ...contentStyle, ...keyboardStyle } : contentStyle} className={cn(`new-sheet after:hidden fixed inset-x-0 bottom-0 z-[70] flex max-h-[calc(100dvh-60px)] flex-col overflow-y-auto rounded-t-[24px] border-0 bg-[var(--new-white)] pt-[10px] ${compact || compose ? "px-4 pb-[calc(30px+env(safe-area-inset-bottom))]" : "px-5 pb-[calc(40px+env(safe-area-inset-bottom))]"} text-[var(--new-ink)] outline-none`, scrollBody && "h-[calc(100dvh-60px)] overflow-hidden pb-0 touch-pan-y!", contentClassName)}>
        {scrollBody ? <DrawerPrimitive.Handle data-exercise-sheet-handle preventCycle className={cn("-mt-[10px] h-11! shrink-0 touch-none! rounded-none! bg-transparent! opacity-100! [&>[data-vaul-handle-hitarea]]:flex [&>[data-vaul-handle-hitarea]]:items-center [&>[data-vaul-handle-hitarea]]:justify-center", compact || compose ? "-mx-4! w-[calc(100%+32px)]!" : "-mx-5! w-[calc(100%+40px)]!")}><span className="h-[5px] w-9 rounded-[3px] bg-[var(--new-handle)]" /></DrawerPrimitive.Handle> : <div className={`mx-auto h-[5px] w-9 shrink-0 rounded-[3px] bg-[var(--new-handle)] ${compose ? "mb-3" : "mb-[14px]"}`} aria-hidden />}
        {scrollBody && <Button variant="ghost" size="icon" aria-label="Close" data-vaul-no-drag onPointerDown={(event) => event.stopPropagation()} onClick={() => onOpenChange(false)} className={cn("absolute right-5 z-10 h-11 w-11 rounded-full bg-transparent p-0 hover:bg-transparent text-[var(--new-ink)] hover:text-[var(--new-ink)]", hideTitle ? "top-[50px]" : "top-11")}><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--new-white)] shadow-sm"><X className="size-[18px]!" /></span></Button>}
        {scrollBody ? <div data-vaul-no-drag className={cn("shrink-0", !hideTitle && "flex min-h-11 flex-col justify-center pr-12")}>{heading}</div> : heading}
        <div data-vaul-no-drag={scrollBody ? "" : undefined} className={cn(!hideTitle && "mt-[10px]", scrollBody && "min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y pb-[calc(24px+env(safe-area-inset-bottom))] [-webkit-overflow-scrolling:touch]", childrenClassName)}>{children}</div>
        {footer && <div data-vaul-no-drag className="shrink-0">{footer}</div>}
      </DrawerPrimitive.Content>
    </DrawerPortal>
  </Drawer>;
}

type SheetButtonProps = ComponentProps<typeof Button>;
export function NewSheetRow({ title, subtitle, leading, trailing, simple = false, destructive = false, className, titleClassName, subtitleClassName, ...props }: Omit<SheetButtonProps, "title"> & {
  title: ReactNode; subtitle?: ReactNode; leading?: ReactNode; trailing?: ReactNode; simple?: boolean; destructive?: boolean;
  titleClassName?: string; subtitleClassName?: string;
}) {
  return <Button variant="ghost" {...props} className={cn("h-auto w-full justify-start gap-3 whitespace-normal rounded-none border-b border-[var(--new-divider)] px-0 py-3 text-left last:border-b-0 disabled:opacity-50", simple && "h-[52px]", className)}>
    {leading && <span className="flex shrink-0 items-center [&>svg]:!size-[22px]">{leading}</span>}
    <span className="min-w-0 flex-1">
      <span className={cn("block text-[16px] text-[var(--new-ink)]", simple ? "font-semibold" : "font-bold", destructive && "text-[var(--new-destructive)]", titleClassName)}>{title}</span>
      {subtitle && <span className={cn("mt-0.5 block text-[13px] font-normal text-[var(--new-muted)]", subtitleClassName)}>{subtitle}</span>}
    </span>
    {trailing}
  </Button>;
}

/** Menu-row icon: 16px by default; canvas-specific menus can request another exact size. */
export function NewSheetMenuIcon({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return <span aria-hidden className="flex shrink-0 items-center [&>svg]:h-[1em] [&>svg]:w-[1em] [&>svg]:[stroke-width:2.25]" style={{ fontSize: size }}>{children}</span>;
}

export function NewSheetIcon({ children, tone = "soft" }: { children: ReactNode; tone?: "soft" | "primary" | "meal" }) {
  return <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] [&>svg]:!size-5", tone === "primary" ? "bg-[var(--new-purple)] text-[var(--new-white)]" : tone === "meal" ? "bg-[var(--new-orange-soft)] text-[var(--new-orange-icon)]" : "bg-[var(--new-soft)] text-[var(--new-purple)]")}>{children}</span>;
}

/** Avatar rows use the stack's own width; NewSheetRow supplies the 12px text gap. */
export function NewSheetAvatars({ members }: { members: RedesignCrewAvatarMember[] }) {
  return <CrewAvatarOverlap members={members} size={30} limit={4} />;
}

export function NewSheetChevron() { return <ChevronRight size={20} className="!size-5 shrink-0 text-[var(--new-chevron)]" />; }
export function NewSheetCheckbox({ checked, canvas = false }: { checked: boolean; canvas?: boolean }) {
  return <span aria-hidden className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px]", canvas ? checked ? "bg-[var(--new-purple)] text-[var(--new-white)]" : "border-2 border-[var(--new-post-radio-off)]" : cn("border", checked ? "border-[var(--new-purple)] bg-[var(--new-purple)] text-[var(--new-white)]" : "border-[var(--new-muted)]"))}>
    {checked && <Check size={canvas ? 15 : 18} className={canvas ? "!size-[15px]" : "!size-[18px]"} />}
  </span>;
}
/** Single-choice marker: 22px ring, purple ring + purple dot when selected. */
export function NewSheetRadio({ checked, variant = "dot", className }: { checked: boolean; variant?: "dot" | "inset"; className?: string }) {
  if (variant === "inset") return <span aria-hidden className={cn("box-border block h-[22px] w-[22px] shrink-0 rounded-full border-2", checked ? "border-[var(--new-purple)] bg-[var(--new-purple)] shadow-[inset_0_0_0_4px_var(--new-white)]" : "border-[var(--new-muted)]", className)} />;
  return <span aria-hidden className={cn("flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2", checked ? "border-[var(--new-purple)]" : "border-[var(--new-muted)]", className)}>
    {checked && <span className="h-[10px] w-[10px] rounded-full bg-[var(--new-purple)]" />}
  </span>;
}
export function NewSheetButton({ secondary = false, className, ...props }: SheetButtonProps & { secondary?: boolean }) {
  return <Button variant="ghost" {...props} className={cn("h-[52px] w-full rounded-[26px] text-[17px] font-bold disabled:opacity-60", secondary ? "mt-[10px] bg-[var(--new-soft)] text-[var(--new-purple-text)] hover:bg-[var(--new-soft)] hover:text-[var(--new-purple-text)]" : "mt-4 bg-[var(--new-purple)] text-[var(--new-white)] hover:bg-[var(--new-purple)] hover:text-[var(--new-white)]", className)} />;
}
export function NewSheetChip({ selected, className, ...props }: SheetButtonProps & { selected: boolean }) {
  return <Button variant="ghost" aria-pressed={selected} {...props} className={cn("h-9 rounded-full border px-3 text-[14px] font-semibold", selected ? "border-[var(--new-purple)] bg-[var(--new-soft)] text-[var(--new-purple-text)] hover:bg-[var(--new-soft)] hover:text-[var(--new-purple-text)]" : "border-[var(--new-handle)] bg-[var(--new-white)] text-[var(--new-ink)] hover:bg-[var(--new-white)] hover:text-[var(--new-ink)]", className)} />;
}