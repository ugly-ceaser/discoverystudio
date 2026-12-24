import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReviewScreen } from "@/features/discovery/interview/review-screen";
import { getProject } from "@/features/projects/queries";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Review" };

// Reading missed answers and comparing them all happens in this page's action.
export const maxDuration = 60;

export default async function ReviewPage({ params }: PageProps<"/projects/[id]/review">) {
  const user = await requireUser();
  const project = await getProject(user.supabase, (await params).id);
  if (!project) notFound();
  return <ReviewScreen project={project} user={user} />;
}
