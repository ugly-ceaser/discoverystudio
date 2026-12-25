import "server-only";

import { cookies } from "next/headers";
import { listProjects } from "@/features/projects/queries";
import { publicEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { currentUser } from "./auth";

const SEEN = "been_here";

type Project = Awaited<ReturnType<typeof listProjects>>[number];

/** `returning` has signed in on this browser before. `active` is signed in now. */
export type Visit =
  { kind: "new" } | { kind: "returning" } | { kind: "active"; project: Project | null };

/** Where this visitor is, so public pages can greet them properly. */
export async function getVisit(): Promise<Visit> {
  const seen = await isReturning();
  try {
    const user = await currentUser();
    if (user) return { kind: "active", project: (await listProjects(user.supabase))[0] ?? null };
  } catch (error) {
    // A greeting is never worth breaking the page for.
    log.error("visit.read", { error });
  }
  return { kind: seen ? "returning" : "new" };
}

/** What the menu of a public page needs. Null when nobody is signed in. */
export async function getMember() {
  try {
    const user = await currentUser();
    return user && { admin: user.admin };
  } catch (error) {
    log.error("visit.read", { error });
    return null;
  }
}

export const isReturning = async () => (await cookies()).has(SEEN);

/** For someone who signs out: the next visitor is greeted like anybody else. */
export async function forgetVisit() {
  (await cookies()).delete(SEEN);
}

/** Says only that someone signed in here, never who. Browsers are often shared. */
export async function rememberVisit() {
  (await cookies()).set(SEEN, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: publicEnv().NEXT_PUBLIC_APP_URL.startsWith("https://"),
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
}
