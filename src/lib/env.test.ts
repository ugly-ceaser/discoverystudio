import { afterEach, describe, expect, it, vi } from "vitest";
import { freePdf, publicEnv, serverEnv } from "./env";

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

describe("freePdf", () => {
  it.each([
    ["production", "https://discoverystudio.store", false],
    ["production", "http://localhost:3000", false],
    ["preview", "https://discoverystudio-dev.vercel.app", true],
    ["", "https://discoverystudio.store", false],
    ["", "http://localhost.evil.com", false],
    ["", "http://localhost:3000", true],
  ])("on %s at %s is %s", (vercel, url, free) => {
    vi.stubEnv("VERCEL_ENV", vercel);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", url);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:1");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "x");
    expect(freePdf()).toBe(free);
  });
});
