import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentScreen } from "@/features/discovery/interview/document-screen";
import { getProject } from "@/features/projects/queries";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Your document" };

export default async function DocumentPage({
  params,
  searchParams,
}: PageProps<"/projects/[id]/document">) {
  const user = await requireUser();
  const project = await getProject(user.supabase, (await params).id);
  if (!project) notFound();
  const { version } = await searchParams;
  return (
    <DocumentScreen
      project={project}
      user={user}
      asked={typeof version === "string" ? version : undefined}
    />
  );
}
