import { describe, expect, it } from "vitest";
import { checkForm } from "@/lib/form";
import { chooseStep, stepSchemas } from "./schema";

describe("chooseStep", () => {
  it("resumes at the first unfinished step", () => {
    expect(chooseStep(0, undefined)).toBe(1);
    expect(chooseStep(2, undefined)).toBe(3);
    expect(chooseStep(3, undefined)).toBeNull();
  });

  it("allows going back but not skipping ahead", () => {
    expect(chooseStep(2, "1")).toBe(1);
    expect(chooseStep(3, "2")).toBe(2);
    expect(chooseStep(0, "3")).toBe(1);
  });

  it("ignores nonsense", () => {
    for (const asked of ["0", "4", "1.5", "x", ["1"]]) expect(chooseStep(3, asked)).toBeNull();
  });
});

describe("stepSchemas", () => {
  it("needs a name and a known type, but not a company", () => {
    expect(checkForm(stepSchemas[0], { name: "  " }).errors).toHaveProperty("name");
    expect(checkForm(stepSchemas[1], {}).errors).toEqual({ type: "Choose the closest match." });
    expect(checkForm(stepSchemas[1], { type: "boat" }).errors).toHaveProperty("type");
    expect(checkForm(stepSchemas[2], {}).data).toEqual({ company: "", client_role: "" });
  });
});
