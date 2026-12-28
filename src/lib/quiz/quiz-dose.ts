/** Sets and reps in plain words for people who have never read "3x8-12". Pure. */
const unit = (n: string, u: string) => (/^min/i.test(u) ? (n === "1" ? "minute" : "minutes") : n === "1" ? "second" : "seconds");
const spell = (s: string) =>
  s
    .replace(/(\d+)\s*[-–]\s*(\d+)/g, "$1 to $2")
    .replace(/(\d+)\s*(sec|min)\b\.?/gi, (_m, n: string, u: string) => `${n} ${unit(n, u)}`);
const setsOf = (n: number) => `${n} ${n === 1 ? "set" : "sets"}`;

/** "3x10 each side" → "3 sets of 10 each side"; "2x30 sec" → "2 sets of 30 seconds". `rounds` comes from the day's note on circuit days. */
export function plainDose(dose: string, rounds: number | null = null): string {
  const raw = dose.trim().replace(/×/g, "x");
  const sets = raw.match(/^(\d+)\s*x\s*(.+)$/i);
  if (sets) return `${setsOf(Number(sets[1]))} of ${spell(sets[2]!.trim())}`;
  const circuit = raw.match(/^(\d+)\s*sec on\s*\/\s*(\d+)\s*sec off$/i);
  if (circuit) {
    const once = `${unitText(circuit[1]!)} on, ${unitText(circuit[2]!)} off`;
    return rounds ? `${rounds} rounds: ${once}` : once;
  }
  return spell(raw).replace(/\s*\/\s*/g, ", ");
}
const unitText = (n: string) => `${n} ${unit(n, "sec")}`;
/** "4 rounds, 30 sec on / 30 sec off" → 4. */
export const roundsIn = (note: string | null | undefined): number | null => {
  const m = (note ?? "").match(/^(\d+)\s*rounds?\b/i);
  return m ? Number(m[1]) : null;
};
/** A built workout's sets. */
export function builtDose(d: { sets: number; reps: string; seconds?: number | undefined }): string {
  return d.seconds ? `${setsOf(d.sets)} of ${unitText(String(d.seconds))}` : `${setsOf(d.sets)} of ${spell(d.reps)}`;
}
