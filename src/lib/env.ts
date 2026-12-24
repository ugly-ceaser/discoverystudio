import { z } from "zod";

// Checked on first use, so `next build` works without secrets.
// NEXT_PUBLIC_* values are inlined at build time and need literal property reads.

const publicSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

const serverSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
});

const emailSchema = z.object({
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive(),
  // Blank for the local test inbox, which has no login.
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().min(1),
  // Where questions from the contact page go.
  TEAM_EMAIL: z.email(),
});

function parse<T extends z.ZodType>(schema: T, input: unknown, label: string): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  // Names and reasons only. Values could be secrets.
  const issues = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  throw new Error(`Invalid ${label} environment. ${issues}`);
}

export function publicEnv() {
  return parse(
    publicSchema,
    {
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    },
    "public",
  );
}

export function serverEnv() {
  if (typeof window !== "undefined") throw new Error("serverEnv() must never run in the browser");
  return parse(serverSchema, process.env, "server");
}

export function emailEnv() {
  if (typeof window !== "undefined") throw new Error("emailEnv() must never run in the browser");
  return parse(emailSchema, process.env, "email");
}

/** Without a key AI is off, and discovery uses only the prepared questions. */
export function openAiKey() {
  if (typeof window !== "undefined") throw new Error("openAiKey() must never run in the browser");
  return process.env.OPENAI_API_KEY?.trim() || null;
}

/**
 * Whether PDFs can be downloaded without paying, to try them out. Only on the dev site
 * and on a developer's computer. Anything unknown counts as the real site.
 */
export function freePdf() {
  if (process.env.VERCEL_ENV) return process.env.VERCEL_ENV === "preview";
  return /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(publicEnv().NEXT_PUBLIC_APP_URL);
}
