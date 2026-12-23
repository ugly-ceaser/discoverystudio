import { describe, expect, it } from "vitest";
import { enquiryEmail, escapeHtml, startEmail } from "./templates";

describe("email templates", () => {
  it("puts the link in both versions", () => {
    const link = "https://discoverystudio.test/start/confirm?start=1&token=2";
    const email = startEmail(link);
    expect(email.text).toContain(link);
    expect(email.html).toContain(`href="${link.replace("&", "&amp;")}"`);
  });

  it("shows a visitor's message as text, never as HTML", () => {
    const email = enquiryEmail({ name: "<b>A</b>", email: "a@b.co", message: "<img src=x>" });
    expect(email.html).not.toMatch(/<b>A|<img/);
    expect(email.text).toContain("<img src=x>");
  });

  it("escapes HTML", () => {
    expect(escapeHtml(`<a href="x">&`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;");
  });
});
