import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/lib/security";

const isProd = process.env.NODE_ENV === "production";
const isHttps = (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // It loads its own data files, so it cannot be bundled.
  serverExternalPackages: ["fontkit"],
  // The PDF reads its fonts from disk, which the build cannot see.
  outputFileTracingIncludes: {
    "/projects/*/document{,/**}": ["src/assets/fonts/*"],
    "/api/paystack": ["src/assets/fonts/*"],
    "/admin/projects/*": ["src/assets/fonts/*"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy({
              supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
              dev: !isProd,
              https: isHttps,
            }),
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Some banks open a window of their own from Paystack's. "same-origin" would cut it off.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Keeps the public dev site out of search results.
          ...(process.env.VERCEL_ENV === "preview"
            ? [{ key: "X-Robots-Tag", value: "noindex" }]
            : []),
          // Only on a real HTTPS site. On localhost it would pin the browser to HTTPS.
          ...(isProd && isHttps
            ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
            : []),
        ],
      },
      {
        // Client answers and account data must never sit in a shared cache.
        source: "/(api|start|onboarding|projects|admin)/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

export default nextConfig;
