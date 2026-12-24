import { makePdf, pdfName, canMakePdf } from "@/features/discovery/interview/document-pdf";
import { getSavedDocument } from "@/features/discovery/interview/document-queries";
import { getProject } from "@/features/projects/queries";
import { isPaid } from "@/features/payment/service";
import { paymentsOn } from "@/lib/env";
import { currentUser } from "@/server/auth";

export const maxDuration = 60;

const notFound = () => new Response("Not found", { status: 404 });

/** The PDF of one approved version, for its owner, once it is paid for. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/projects/[id]/document/pdf">,
) {
  if (!paymentsOn()) return notFound();
  const user = await currentUser();
  if (!user) return notFound();
  const version = Number(new URL(request.url).searchParams.get("version"));
  if (!Number.isInteger(version) || version < 1 || version > 1_000_000) return notFound();
  const project = await getProject(user.supabase, (await params).id);
  const saved = project && (await getSavedDocument(user.supabase, project.id, version));
  if (!saved || !(await isPaid(project.id, version))) return notFound();
  if (!canMakePdf(saved.content)) return new Response("Unsupported alphabet", { status: 422 });
  const file = { content: saved.content, version, approvedAt: saved.approved_at };
  return new Response(new Uint8Array(await makePdf(file)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${pdfName(file)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
