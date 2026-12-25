import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { textLink } from "@/features/admin/parts";
import { getAdminProject, openShared } from "@/features/admin/queries";
import { getSavedDocument } from "@/features/discovery/interview/document-queries";
import { DocumentSheet } from "@/features/discovery/interview/document-sheet";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Document" };

/** One approved version, exactly as the client approved it. */
export default async function AdminDocumentPage({
  params,
  searchParams,
}: PageProps<"/admin/projects/[id]/document">) {
  const user = await requireAdmin();
  const project = await getAdminProject((await params).id);
  const version = z.coerce
    .number()
    .int()
    .positive()
    .safeParse((await searchParams).version);
  if (!project || !version.success || !(await openShared(project.id, user))) notFound();
  const saved = await getSavedDocument(createAdminClient(), project.id, version.data);
  if (!saved) notFound();
  return (
    <>
      <Link
        href={`/admin/projects/${project.id}?view=records`}
        className={`${textLink} mb-4 inline-flex min-h-11 items-center`}
      >
        Back to the project
      </Link>
      <div className="bg-mist -mx-5 p-5 sm:mx-0 sm:p-8">
        <DocumentSheet
          content={saved.content}
          version={saved.version}
          approvedAt={saved.approved_at}
        />
      </div>
    </>
  );
}
