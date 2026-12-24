import { afterEach, describe, expect, it, vi } from "vitest";
import { paymentsOn, publicEnv, serverEnv } from "./env";

afterEach(() => vi.unstubAllEnvs());

describe("environment", () => {
  it("returns valid public settings and defaults the app URL", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:55421");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "key");
    expect(publicEnv().NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
  });

  it("names the bad setting without printing its value", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "not-a-url-secret");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "key");
    expect(() => publicEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(() => publicEnv()).not.toThrow(/not-a-url-secret/);
  });

  it("rejects a missing server key", () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    expect(() => serverEnv()).toThrow(/SUPABASE_SECRET_KEY/);
  });
});

describe("paymentsOn", () => {
  it.each([
    ["production", "sk_live_x", true],
    // Otherwise a test card would get the document on the real site.
    ["production", "sk_test_x", false],
    ["production", "", false],
    ["preview", "sk_test_x", true],
    ["", "sk_test_x", true],
    ["", "", false],
  ])("on %s with %s is %s", (vercel, key, on) => {
    vi.stubEnv("VERCEL_ENV", vercel);
    vi.stubEnv("PAYSTACK_SECRET_KEY", key);
    vi.stubEnv("PAYSTACK_WEBHOOK_SECRET", "whsec_x");
    expect(paymentsOn()).toBe(on);
  });
});
