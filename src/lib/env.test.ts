import { afterEach, describe, expect, it, vi } from "vitest";
import { publicEnv, serverEnv } from "./env";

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
