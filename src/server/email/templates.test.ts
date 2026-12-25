import { describe, expect, it } from "vitest";
import { deletionEmail, enquiryEmail, escapeHtml, startEmail } from "./templates";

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

  it("says which project goes, when, and how to keep it", () => {
    const link = "https://discoverystudio.test/projects/1";
    const email = deletionEmail({ link, name: "<b>Farm</b>", on: "2027-01-08T07:00:00Z" });
    expect(email.text).toContain("deleted after 8 January 2027");
    expect(email.text).toContain("“<b>Farm</b>”");
    expect(email.text).toContain(link);
    expect(email.html).not.toContain("<b>Farm");
  });

  it("escapes HTML", () => {
    expect(escapeHtml(`<a href="x">&`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;");
  });
});
