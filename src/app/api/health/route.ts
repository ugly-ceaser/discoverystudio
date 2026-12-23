import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/** 200 when the app, Supabase API and database all answer. Otherwise 503. */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  let database: "ok" | "unreachable" | "not_configured" = "not_configured";
  if (url && key) {
    try {
      const res = await fetch(`${url}/rest/v1/rpc/app_health`, {
        headers: { apikey: key },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
      database = res.ok && (await res.json()) === "ok" ? "ok" : "unreachable";
    } catch (error) {
      log.warn("health.database", { error });
      database = "unreachable";
    }
  }

  const healthy = database === "ok";
  return Response.json(
    { status: healthy ? "ok" : "degraded", database },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
