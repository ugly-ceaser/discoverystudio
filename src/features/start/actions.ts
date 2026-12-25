"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { resumePath } from "@/features/projects/queries";
import { checkForm, emailField, type FieldErrors } from "@/lib/form";
import { log } from "@/lib/log";
import { createClient } from "@/lib/supabase/server";
import { currentUser } from "@/server/auth";
import { forgetVisit, rememberVisit } from "@/server/visit";
import { visitorHash } from "@/server/visitor";
import { newProjectSchema, startSchema, type NewProject, type Start } from "./schema";
import { addProject, openProject, requestSignIn, requestStart, resendLink } from "./service";

type LinkResult<T> =
  | { status: "sent"; email: string }
  | { status: "invalid"; errors: FieldErrors<T> }
  | { status: "limited" | "failed" };
export type StartResult = LinkResult<Start>;
export type SignInResult = LinkResult<{ email: string }>;

export async function startDiscovery(input: unknown): Promise<StartResult> {
  const { data, errors } = checkForm(startSchema, input);
  if (errors) return { status: "invalid", errors };
  try {
    const status = await requestStart(data, await visitorHash());
    return status === "sent" ? { status, email: data.email } : { status };
  } catch (error) {
    log.error("start.request", { error });
    return { status: "failed" };
  }
}

export type NewProjectResult =
  | { status: "created"; id: string }
  | { status: "invalid"; errors: FieldErrors<NewProject> }
  | { status: "limited" | "signed_out" | "failed" };

/** Saves another idea as a new project, with its name as the first setup step. */
export async function startProject(input: unknown): Promise<NewProjectResult> {
  const { data, errors } = checkForm(newProjectSchema, input);
  if (errors) return { status: "invalid", errors };
  try {
    const user = await currentUser();
    if (!user) return { status: "signed_out" };
    const id = await addProject(data.idea, user, await visitorHash());
    if (!id) return { status: "limited" };
    const { error } = await user.supabase
      .from("projects")
      .update({ name: data.name, steps_done: 1 })
      .eq("id", id);
    // The idea is safe by now, and the project asks for its name again.
    if (error) log.error("start.name", { error: error.message });
    revalidatePath("/projects", "layout");
    return { status: "created", id };
  } catch (error) {
    log.error("start.project", { error });
    return { status: "failed" };
  }
}

export async function signIn(input: unknown): Promise<SignInResult> {
  const { data, errors } = checkForm(z.object({ email: emailField }), input);
  if (errors) return { status: "invalid", errors };
  try {
    const status = await requestSignIn(data.email, await visitorHash());
    return status === "sent" ? { status, email: data.email } : { status };
  } catch (error) {
    log.error("sign_in.request", { error });
    return { status: "failed" };
  }
}

const linkSchema = z.object({
  start: z.uuid().optional(),
  token: z.string().min(1).max(200),
});

/**
 * Uses the one-time link. This runs on a button press, not when the page opens,
 * because some mail scanners open every link and would use it up.
 */
export async function openLink(form: FormData) {
  const link = linkSchema.safeParse(Object.fromEntries(form));
  if (!link.success) redirect("/start/confirm");
  const { start, token } = link.data;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: token, type: "email" });
  if (error || !data.user) {
    // Someone who opens their used link again, while still signed in, carries on.
    const user = await currentUser();
    if (user) redirect(await resumePath(user.supabase));
    redirect(start ? `/start/confirm?start=${start}` : "/start/confirm");
  }
  await rememberVisit();
  const project = start ? await openProject(start, data.user) : null;
  redirect(project ? `/projects/${project}` : await resumePath(supabase));
}

export async function sendNewLink(form: FormData) {
  const start = z.uuid().safeParse(form.get("start"));
  if (!start.success) redirect("/sign-in");
  let result: "sent" | "limited" | "failed";
  try {
    result = await resendLink(start.data, await visitorHash());
  } catch (error) {
    log.error("start.resend", { error });
    result = "failed";
  }
  redirect(`/start/confirm?start=${start.data}&result=${result}`);
}

export async function signOut() {
  const supabase = await createClient();
  // This device only. Other devices stay signed in.
  await supabase.auth.signOut({ scope: "local" });
  await forgetVisit();
  redirect("/");
}
