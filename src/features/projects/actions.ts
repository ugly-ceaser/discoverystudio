"use server";

import { revalidatePath } from "next/cache";
import { checkForm, type FieldErrors } from "@/lib/form";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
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

/** Deletes everything about a project but the bare record of a payment. For its owner only. */
export async function deleteProject(id: string): Promise<"deleted" | "signed_out" | "failed"> {
  const user = await currentUser();
  if (!user) return "signed_out";
  try {
    const { data, error } = await createAdminClient().rpc("delete_project", {
      p_project: String(id),
      p_user: user.id,
    });
    if (error) throw new Error(error.message);
    // Somebody else's, or already gone.
    if (!data) return "failed";
  } catch (error) {
    log.error("project.delete", { error });
    return "failed";
  }
  revalidatePath("/projects", "layout");
  return "deleted";
}

/** Opens a project to our team for 7 days, or closes it again. For its owner only. */
export async function setTeamAccess(
  id: string,
  open: boolean,
): Promise<"saved" | "signed_out" | "failed"> {
  const user = await currentUser();
  if (!user) return "signed_out";
  try {
    const { data, error } = await createAdminClient().rpc("set_team_access", {
      p_project: String(id),
      p_user: user.id,
      p_open: open === true,
    });
    if (error) throw new Error(error.message);
    if (!data) return "failed";
  } catch (error) {
    log.error("project.team_access", { error });
    return "failed";
  }
  revalidatePath("/projects", "layout");
  return "saved";
}
