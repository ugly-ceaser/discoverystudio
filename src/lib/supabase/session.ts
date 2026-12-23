import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/** Acts as the signed-in user, so row level security applies. */
export function createSessionClient(cookies: CookieMethodsServer) {
  const env = publicEnv();
  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies,
      // Page scripts never need the session, so they cannot read it.
      cookieOptions: { httpOnly: true, secure: env.NEXT_PUBLIC_APP_URL.startsWith("https://") },
    },
  );
}
