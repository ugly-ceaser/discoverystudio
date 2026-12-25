/** "$8", or "$9.50" when there are cents. */
export const dollars = (cents: number) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;

/** The database allows nothing outside this range either. */
export const PRICE_RANGE = { min: 100, max: 10_000 };

/** Reads "9", "$9" or "9.50" as cents. Null for anything else, or outside the range. */
export function readPrice(text: string): number | null {
  const match = /^\$?\s*(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents >= PRICE_RANGE.min && cents <= PRICE_RANGE.max ? cents : null;
}
