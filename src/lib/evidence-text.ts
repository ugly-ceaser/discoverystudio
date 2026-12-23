/** Splits an answer around its evidence. Returns null when the range is not valid for the text. */
export function splitEvidence(text: string, start: number, end: number) {
  const valid =
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    start < end &&
    end <= text.length;
  if (!valid) return null;
  return { before: text.slice(0, start), match: text.slice(start, end), after: text.slice(end) };
}
