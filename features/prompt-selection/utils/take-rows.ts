import type { LibraryRow, PickMethod } from '../types/prompt-selection';

/**
 * The first, last or random `count` of these prompts, or all of them when there are fewer. They keep
 * the list's order, random ones too. `random` gives a number from 0 up to 1.
 */
export function takeRows(
  method: PickMethod,
  count: number,
  rows: LibraryRow[],
  random: () => number = Math.random
): LibraryRow[] {
  if (method === 'FIRST') return rows.slice(0, count);
  if (method === 'LAST') return rows.slice(Math.max(rows.length - count, 0));

  // Shuffle only as many places as are taken
  const places = rows.map((_row, place) => place);
  const wanted = Math.min(count, rows.length);
  for (let place = 0; place < wanted; place += 1) {
    const other = place + Math.floor(random() * (places.length - place));
    [places[place], places[other]] = [places[other], places[place]];
  }
  return places
    .slice(0, wanted)
    .sort((one, next) => one - next)
    .map((place) => rows[place]);
}
