import type { Metadata } from "next";
import { NewProjectForm } from "@/features/start/new-project-form";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Start another idea" };

export default async function NewProjectPage() {
  await requireUser();
  return <NewProjectForm />;
}
