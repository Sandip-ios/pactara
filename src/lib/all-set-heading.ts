/** Choose the largest allowed tier that fits every whole word. */
export function allSetHeadingSize(availableWidth: number, wordWidth: (size: number) => number): 32 | 28 | 24 {
  for (const size of [32, 28, 24] as const) {
    if (wordWidth(size) <= availableWidth) return size;
  }
  return 24;
}