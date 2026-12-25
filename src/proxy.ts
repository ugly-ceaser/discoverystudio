import { NextResponse, type NextRequest } from "next/server";
import { createSessionClient } from "@/lib/supabase/session";

/**
 * Keeps people signed in. A session needs refreshing every hour, and only a
 * response can save the new cookies. Access is checked in each page and action.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createSessionClient({
    getAll: () => request.cookies.getAll(),
    setAll(items, headers) {
      for (const { name, value } of items) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of items) response.cookies.set(name, value, options);
      for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: [
    "/",
    "/projects/:path*",
    "/admin/:path*",
    "/sign-in",
    "/start/:path*",
    // Their menu depends on who is signed in.
    "/consent",
    "/contact",
    "/privacy",
    "/refunds",
  ],
};
