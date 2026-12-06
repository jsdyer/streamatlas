// Whole-dollar revenue. Each unit below is 1/4000 of a dollar, enough to
// represent even the 15% minimum on half a cent without rounding.
export const threshold = 1_250_000;
export function contribution(revenue) {
  if (!Number.isSafeInteger(revenue) || revenue < 0 || revenue > 1_000_000_000) return null;
  const excess = Math.max(0, revenue - threshold);
  const total = excess ? 4_000_000 + 20 * excess : 0;
  const community = total / 20 * 3;
  const directed = total / 20 * 9;
  return {
    excess,
    total: total / 4000,
    community: community / 4000,
    directed: directed / 4000,
    remaining: (total - community - directed) / 4000
  };
}
