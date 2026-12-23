import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint();

async function blocked(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return result!.messages.some((m) => m.ruleId?.startsWith("no-restricted"));
}

const service = "src/features/discovery/service.ts";
const engine = "src/features/discovery/engine.ts";

describe("architecture lint rules", () => {
  it("keeps OpenAI inside server/ai", async () => {
    const code = 'import OpenAI from "openai";\nexport default OpenAI;\n';
    expect(await blocked(code, service)).toBe(true);
    expect(await blocked(code, "src/server/ai/client.ts")).toBe(false);
  }, 30_000);

  it("keeps AI out of the discovery engine", async () => {
    const code = 'import { analyse } from "@/server/ai/analyse";\nexport default analyse;\n';
    expect(await blocked(code, engine)).toBe(true);
    expect(await blocked(code, service)).toBe(false);
  }, 30_000);

  it.each([
    ["await supabase.auth.signUp({ email, password });", true],
    ["await supabase.auth.resetPasswordForEmail(email);", true],
    ["await supabase.auth.resend({ type: 'signup', email });", true],
    ["await supabase.auth.updateUser({ email });", true],
    ["await admin.auth.admin.inviteUserByEmail(email);", true],
    ["await supabase.auth.updateUser({ password });", false],
    ["await admin.auth.admin.generateLink({ type: 'recovery', email });", false],
    ["await supabase.auth.signInWithPassword({ email, password });", false],
  ])(
    "%s blocked: %s",
    async (code, expected) => {
      expect(await blocked(code, "src/features/auth/actions.ts")).toBe(expected);
    },
    30_000,
  );
});
