import "server-only";

import { cookies } from "next/headers";
import { createSessionClient } from "./session";

export async function createClient() {
  // Read cookies first: it marks the page as per-visitor, so the build never tries to pre-render it.
  const store = await cookies();
  return createSessionClient({
    getAll: () => store.getAll(),
    setAll(items) {
      try {
        for (const { name, value, options } of items) store.set(name, value, options);
      } catch {
        // Server Components cannot write cookies. src/proxy.ts refreshes the session instead.
      }
    },
  });
}
