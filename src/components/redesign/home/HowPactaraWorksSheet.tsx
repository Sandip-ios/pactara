import { NewSheet } from "../NewSheet";

const STEPS = [
  ["Check in when you train", "A 5-second video. It keeps your streak going."],
  ["A crew keeps you honest", "In a crew, people see who showed up today and who didn't."],
  ["Follow people, save what works", "Their workouts, meals and plans show up in your feed."],
  ["Share your own", "Post workouts and meals, or build a plan for others."],
] as const;

export function HowPactaraWorksSheet({ open, onOpenChange, onGotIt }: { open: boolean; onOpenChange: (o: boolean) => void; onGotIt: () => void }) {
  return (
    <NewSheet open={open} onOpenChange={onOpenChange} title="How Pactara works" hideTitle>
      <p aria-hidden className="m-0 text-[26px] font-extrabold tracking-[-0.5px] text-[#141218]">How Pactara works</p>
      <ol className="m-0 mt-5 flex list-none flex-col gap-[18px] p-0">
        {STEPS.map(([t, b], i) => (
          <li key={t} className="flex gap-[14px]">
            <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-[#7C3AED] text-[14px] font-extrabold text-white">{i + 1}</span>
            <span className="min-w-0 pt-[3px]"><span className="block text-[16px] font-bold">{t}</span><span className="mt-0.5 block text-[14px] leading-[1.4] text-[#6B6660]">{b}</span></span>
          </li>
        ))}
      </ol>
      <button type="button" onClick={onGotIt} className="mt-7 h-14 w-full rounded-[28px] bg-[#7C3AED] text-[17px] font-bold text-white">Got it</button>
    </NewSheet>
  );
}
