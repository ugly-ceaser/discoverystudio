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

/** Who may open the admin dashboard, separated by commas. Without it, nobody may. */
export function adminEmails() {
  if (typeof window !== "undefined") throw new Error("adminEmails() must never run in the browser");
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.includes("@"));
}

/** What Vercel sends with the daily clean-up. Without it, nobody can start one. */
export function cronSecret() {
  if (typeof window !== "undefined") throw new Error("cronSecret() must never run in the browser");
  return process.env.CRON_SECRET?.trim() || null;
}

/** Without a key AI is off, and discovery uses only the prepared questions. */
export function openAiKey() {
  if (typeof window !== "undefined") throw new Error("openAiKey() must never run in the browser");
  return process.env.OPENAI_API_KEY?.trim() || null;
}

const paymentSchema = z.object({
  PAYSTACK_SECRET_KEY: z.string().regex(/^sk_(test|live)_/, "must start with sk_test_ or sk_live_"),
  PAYSTACK_WEBHOOK_SECRET: z.string().startsWith("whsec_"),
  // Only the browser tests change these.
  PAYSTACK_BASE_URL: z.url().default("https://api.paystack.co"),
  RATES_URL: z.url().default("https://open.er-api.com/v6/latest/USD"),
});

export function paymentEnv() {
  if (typeof window !== "undefined") throw new Error("paymentEnv() must never run in the browser");
  return parse(paymentSchema, process.env, "payment");
}

/** Whether payments move real money. */
export const liveMode = () => paymentEnv().PAYSTACK_SECRET_KEY.startsWith("sk_live_");

/**
 * Whether anybody can pay. A test key on the real site would give documents away, so
 * there it counts as no key.
 */
export function paymentsOn() {
  if (!process.env.PAYSTACK_SECRET_KEY) return false;
  return process.env.VERCEL_ENV !== "production" || liveMode();
}
