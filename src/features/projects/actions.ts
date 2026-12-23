"use server";

import { revalidatePath } from "next/cache";
import { checkForm, type FieldErrors } from "@/lib/form";
import { log } from "@/lib/log";
import { currentUser } from "@/server/auth";
import { getProject } from "./queries";
import { stepSchemas, type SetupValues } from "./schema";

export type SaveResult =
  | { status: "invalid"; errors: FieldErrors<SetupValues> }
  | { status: "saved" | "signed_out" | "failed" };

/** Saves one setup step. Saving an earlier step again never loses later ones. */
export async function saveStep(id: string, step: number, input: unknown): Promise<SaveResult> {
  const user = await currentUser();
  if (!user) return { status: "signed_out" };
  const schema = stepSchemas[step - 1];
  if (!schema) return { status: "failed" };
  const { data, errors } = checkForm<Partial<SetupValues>>(schema, input);
  if (errors) return { status: "invalid", errors };

  try {
    const project = await getProject(user.supabase, String(id));
    if (!project || step > project.steps_done + 1) return { status: "failed" };
    const { data: saved, error } = await user.supabase
      .from("projects")
      .update({ ...data, steps_done: Math.max(project.steps_done, step) })
      .eq("id", project.id)
      .select("id");
    if (error) throw new Error(`Could not save the step: ${error.message}`);
    if (saved.length === 0) return { status: "failed" };
  } catch (error) {
    log.error("project.save_step", { error, step });
    return { status: "failed" };
  }
  revalidatePath("/projects", "layout");
  return { status: "saved" };
}
