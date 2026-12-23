import { describe, expect, it } from "vitest";
import { checkForm } from "@/lib/form";
import { startSchema } from "./schema";

describe("startSchema", () => {
  it("tidies the email but keeps the idea exactly as typed", () => {
    const { data } = checkForm(startSchema, {
      email: " Ada@Example.com ",
      idea: " Hi\n",
      consent: true,
    });
    expect(data).toEqual({ email: "ada@example.com", idea: " Hi\n", consent: true });
  });

  it("gives one message for each invalid field", () => {
    const { errors } = checkForm(startSchema, { email: "ada@", idea: "  ", consent: false });
    expect(Object.keys(errors!)).toEqual(["idea", "email", "consent"]);
  });

  it("rejects missing and oversized input", () => {
    expect(checkForm(startSchema, null).data).toBeNull();
    const long = { email: "a@b.co", idea: "x".repeat(4001), consent: true };
    expect(checkForm(startSchema, long).errors?.idea).toBeDefined();
  });
});
