import { describe, expect, it, vi } from "vitest";
import { agreement, periodOf } from "./queries";

vi.mock("server-only", () => ({}));

const opinion = (
  case_id: string,
  admin_id: string,
  verdict: "CORRECT" | "INCORRECT",
  status = "PASSED",
) => ({ case_id, admin_id, verdict, status }) as Parameters<typeof agreement>[0][number];

describe("agreement", () => {
  it("counts the newest opinion of each person, and people may disagree", () => {
    // Newest first.
    const all = [
      opinion("a", "1", "INCORRECT"),
      opinion("a", "1", "CORRECT"),
      opinion("a", "2", "CORRECT"),
    ];
    expect(agreement(all)).toEqual({ opinions: 2, same: 1 });
  });

  it("sees a fault in a failed case as agreement, and leaves out what the lab didn't decide", () => {
    const all = [
      opinion("a", "1", "INCORRECT", "FAILED"),
      opinion("b", "1", "CORRECT", "NEEDS_HUMAN_REVIEW"),
    ];
    expect(agreement(all)).toEqual({ opinions: 1, same: 1 });
    expect(agreement([])).toEqual({ opinions: 0, same: 0 });
  });
});

it("ignores a period that does not exist", () => {
  expect(["7", "8", "toString", ["7"], undefined].map(periodOf)).toEqual([
    "7",
    "30",
    "30",
    "30",
    "30",
  ]);
});
