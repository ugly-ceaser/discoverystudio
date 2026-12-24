import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentScreen } from "@/features/discovery/interview/document-screen";
import { getProject } from "@/features/projects/queries";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Your document" };

// Emails a paid document again after a failure, which includes making the PDF.
export const maxDuration = 60;

export default async function DocumentPage({
  params,
  searchParams,
}: PageProps<"/projects/[id]/document">) {
  const user = await requireUser();
  const project = await getProject(user.supabase, (await params).id);
  if (!project) notFound();
  const { version, payment } = await searchParams;
  return (
    <DocumentScreen
      project={project}
      user={user}
      returned={payment === "open"}
      asked={typeof version === "string" ? version : undefined}
    />
  );
}
