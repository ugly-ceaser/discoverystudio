import { afterEach, expect, it, vi } from "vitest";
import { currentUser, requireAdmin } from "./auth";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
  redirect: (to: string) => {
    throw new Error(`to ${to}`);
  },
}));
const session = vi.hoisted(() => ({ claims: null as object | null }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: session.claims && { claims: session.claims } }) },
  }),
}));
afterEach(() => vi.unstubAllEnvs());

const signIn = (email: string, method = "otp") =>
  (session.claims = { sub: "1", email, amr: [{ method, timestamp: 1 }] });

it("lets in only listed people who opened an emailed link", async () => {
  vi.stubEnv("ADMIN_EMAILS", " Boss@Example.com, second@example.com ,");
  signIn("boss@example.com");
  expect((await requireAdmin()).email).toBe("boss@example.com");
  signIn("second@example.com");
  expect((await requireAdmin()).admin).toBe(true);
  // Somebody could set a password for an address that is not theirs.
  signIn("boss@example.com", "password");
  await expect(requireAdmin()).rejects.toThrow("not found");
  session.claims = { sub: "1", email: "boss@example.com" };
  await expect(requireAdmin()).rejects.toThrow("not found");
  signIn("notboss@example.com");
  await expect(requireAdmin()).rejects.toThrow("not found");
  session.claims = null;
  await expect(requireAdmin()).rejects.toThrow("to /sign-in");
});

it("has no admins without the setting", async () => {
  for (const setting of ["", "none", ","]) {
    vi.stubEnv("ADMIN_EMAILS", setting);
    for (const email of ["boss@example.com", "none"]) {
      signIn(email);
      expect((await currentUser())!.admin).toBe(false);
    }
  }
});
