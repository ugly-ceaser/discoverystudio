import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "./security";

describe("contentSecurityPolicy", () => {
  it("allows eval only in development", () => {
    expect(contentSecurityPolicy({ dev: true })).toContain("'unsafe-eval'");
    expect(contentSecurityPolicy({})).not.toContain("'unsafe-eval'");
  });

  it("allows only the Supabase origin, not its path", () => {
    const csp = contentSecurityPolicy({ supabaseUrl: "https://x.supabase.co/path" });
    expect(csp).toContain("connect-src 'self' https://x.supabase.co;");
  });

  it("shows only Paystack inside our pages, and our pages inside nobody's", () => {
    const csp = contentSecurityPolicy({});
    expect(csp).toContain("frame-src https://checkout.paystack.com;");
    expect(csp).toContain("frame-ancestors 'none'");
  });
});
