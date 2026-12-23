import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/** Acts as the signed-in user, so row level security applies. */
export async function createClient() {
  // Read cookies first: it marks the page as per-visitor, so the build never tries to pre-render it.
  const store = await cookies();
  const env = publicEnv();
  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll(items) {
          try {
            for (const { name, value, options } of items) store.set(name, value, options);
          } catch {
            // Server Components cannot write cookies. The Phase 2 proxy refreshes the session.
          }
        },
      },
    },
  );
}
