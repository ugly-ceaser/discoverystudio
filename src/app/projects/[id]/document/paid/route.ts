import { after } from "next/server";
import { checkPayment, deliver } from "@/features/payment/service";
import { getProject } from "@/features/projects/queries";
import { paymentsOn } from "@/lib/env";
import { log } from "@/lib/log";
import { currentUser } from "@/server/auth";

export const maxDuration = 60;

/**
 * Where Paystack sends the client after paying. The address proves nothing: we ask
 * Paystack ourselves, and then show the document.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/projects/[id]/document/paid">,
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const reference = searchParams.get("reference") ?? "";
  const version = Number(searchParams.get("version"));
  const user = await currentUser();
  const project = user && paymentsOn() ? await getProject(user.supabase, id) : null;
  let back = project ? `/projects/${project.id}/document` : "/projects";
  if (user && project && Number.isInteger(version) && version > 0) {
    back += `?version=${version}`;
    // Row level security: only their own payments are found.
    const { data: mine } = await user.supabase
      .from("payments")
      .select("reference")
      .eq("project_id", project.id)
      .eq("version", version)
      .eq("reference", reference)
      .maybeSingle();
    try {
      if (mine && (await checkPayment(reference)) === "paid") after(() => deliver(reference));
      else back += "&payment=open";
    } catch (error) {
      log.error("payment.return", { error });
      back += "&payment=open";
    }
  }
  // Relative, so it stays on the address the client is using.
  return new Response(null, {
    status: 303,
    headers: { Location: back, "Cache-Control": "private, no-store" },
  });
}
