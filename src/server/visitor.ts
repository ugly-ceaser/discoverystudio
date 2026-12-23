import "server-only";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { serverEnv } from "@/lib/env";

/**
 * Identifies a connection for rate limits without storing its address.
 * The host must overwrite x-forwarded-for, or a visitor could fake it.
 */
export async function visitorHash() {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return createHmac("sha256", serverEnv().SUPABASE_SECRET_KEY).update(ip).digest("hex");
}
