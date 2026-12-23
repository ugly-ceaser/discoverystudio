import { expect, it } from "vitest";
import { exampleAnswer, exampleItems } from "./example";

it("every quote in the landing page example appears in the answer", () => {
  for (const { quote } of exampleItems) {
    if (quote) expect(exampleAnswer).toContain(quote);
  }
});
