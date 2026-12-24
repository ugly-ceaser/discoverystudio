import { expect, it, vi } from "vitest";
import { containing, listQuery } from "./queries";

vi.mock("server-only", () => ({}));

it("reads only what an address can mean", () => {
  const filters = { paid: "Paid" };
  expect(listQuery({ q: "  clinic ", show: "paid", page: "3" }, filters)).toEqual({
    search: "clinic",
    filter: "paid",
    page: 3,
  });
  const nothing = { search: "", filter: "", page: 1 };
  for (const page of ["0", "-1", "1.5", "x", "1e9", ["2", "3"]])
    expect(listQuery({ page, show: "toString", q: ["a"] }, filters).page).toBe(1);
  expect(listQuery({ show: "other" }, filters)).toEqual(nothing);
});

it("searches for the signs people type, not patterns", () => {
  expect(containing("50%_a\\b")).toBe("%50\\%\\_a\\\\b%");
});
