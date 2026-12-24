type CspOptions = { supabaseUrl?: string; dev?: boolean; https?: boolean };

/**
 * Policy for the static pages that exist so far. Next inlines its page data in
 * script tags, and a prerendered page cannot carry a per-request nonce, so
 * scripts need 'unsafe-inline'. Signed-in pages get a nonce policy in Phase 2.
 */
export function contentSecurityPolicy({ supabaseUrl, dev = false, https = false }: CspOptions) {
  const supabase = supabaseUrl ? ` ${new URL(supabaseUrl).origin}` : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${supabase}${dev ? " ws:" : ""}`,
    // Paystack's payment window, and nothing else.
    "frame-src https://checkout.paystack.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}
