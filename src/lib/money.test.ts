import { expect, it } from "vitest";
import { dollars, readPrice } from "./money";

it("reads a price the way people type it", () => {
  for (const [text, cents] of [
    ["8", 800],
    [" $9 ", 900],
    ["9.5", 950],
    ["9.05", 905],
    ["1", 100],
    ["100.00", 10_000],
  ] as const)
    expect(readPrice(text)).toBe(cents);
  // Never a guess: 9,50 could be 950 dollars.
  for (const text of ["", "0.99", "100.01", "800", "9,50", "-9", "9.505", "1e2", "nine", "9 5"])
    expect(readPrice(text)).toBeNull();
});

it("shows cents only when there are any", () => {
  expect([800, 950, 905, 10_000].map(dollars)).toEqual(["$8", "$9.50", "$9.05", "$100"]);
});
