import { createHash, timingSafeEqual } from "node:crypto";
import { cleanUp } from "@/features/cleanup/service";
import { cronSecret } from "@/lib/env";
import { log } from "@/lib/log";

export const maxDuration = 60;

const hash = (text: string) => createHash("sha256").update(text).digest();

/** Vercel calls this once a day on the live site, with our secret. See vercel.json. */
export async function GET(request: Request) {
  const secret = cronSecret();
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(hash(given), hash(`Bearer ${secret}`)))
    return new Response(null, { status: 401 });
  try {
    return Response.json(await cleanUp(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    log.error("cleanup.failed", { error });
    return new Response(null, { status: 500 });
  }
}
