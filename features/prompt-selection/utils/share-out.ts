/**
 * How many prompts each library runs, given how many it has (Infinity when unknown); the order is
 * the order they were chosen in.
 *
 * Libraries share the limit equally, a library too small for its share passes the rest on, and an
 * odd prompt goes to the library chosen first: 100 prompts from libraries of 5 and 6000 are 5 and
 * 95. The backend runs the same split (apps/model_audits/services/prompt_limit.py, `share_out`).
 */
export function shareOut(limit: number, available: number[]): number[] {
  const shares = available.map(() => 0);
  let left = Math.max(limit, 0);

  while (left > 0) {
    const waiting = available.flatMap((count, place) => (shares[place] < count ? [place] : []));
    if (waiting.length === 0) break;

    const each = Math.floor(left / waiting.length);
    const odd = left % waiting.length;
    waiting.forEach((place, turn) => {
      const given = Math.min(each + (turn < odd ? 1 : 0), available[place] - shares[place]);
      shares[place] += given;
      left -= given;
    });
  }
  return shares;
}
