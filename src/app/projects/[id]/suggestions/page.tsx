import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SuggestionScreen } from "@/features/discovery/interview/suggestion-screen";
import { getProject } from "@/features/projects/queries";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Our suggestions" };

// Writing the suggestions happens in this page's action.
export const maxDuration = 60;

export default async function SuggestionsPage({ params }: PageProps<"/projects/[id]/suggestions">) {
  const user = await requireUser();
  const project = await getProject(user.supabase, (await params).id);
  if (!project) notFound();
  return <SuggestionScreen project={project} user={user} />;
}
