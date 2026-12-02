/** Workout Match card grid: 3 columns, 2 rows up to 6 exercises, 3 rows from 7; spare slots widen tiles. */
export type GridTile = { index: number; colSpan: 1 | 2 | 3; rowSpan: 1 | 2; more: number };
export type GridLayout = { rows: 2 | 3; tiles: GridTile[] };

export function gridLayout(n: number): GridLayout {
  if (n <= 0) return { rows: 2, tiles: [] };
  if (n === 1) return { rows: 2, tiles: [{ index: 0, colSpan: 3, rowSpan: 2, more: 0 }] };
  if (n === 2) return { rows: 2, tiles: [{ index: 0, colSpan: 2, rowSpan: 2, more: 0 }, { index: 1, colSpan: 1, rowSpan: 2, more: 0 }] };
  const shown = Math.min(n, 9);
  const rows: 2 | 3 = n <= 6 ? 2 : 3;
  const tiles: GridTile[] = Array.from({ length: shown }, (_, i) => ({ index: i, colSpan: 1, rowSpan: 1, more: 0 }));
  if (n === 3) {
    tiles[0] = { index: 0, colSpan: 2, rowSpan: 2, more: 0 };
    return { rows, tiles };
  }
  const spare = rows * 3 - shown;
  if (spare >= 1) tiles[0] = { ...tiles[0]!, colSpan: 2 };
  if (spare >= 2) tiles[shown - 1] = { ...tiles[shown - 1]!, colSpan: 2 };
  if (n >= 10) tiles[8] = { ...tiles[8]!, more: n - 8 };
  return { rows, tiles };
}
