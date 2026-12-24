import "server-only";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { log } from "@/lib/log";
import { currentUser } from "@/server/auth";
import type { MoveResult } from "../actions";

export type User = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** Checks the person and the input, then runs `save`. Never logs what the client wrote. */
export async function run<T extends z.ZodType>(
  name: string,
  schema: T,
  input: unknown,
  save: (user: User, data: z.output<T>) => Promise<MoveResult>,
): Promise<MoveResult> {
  try {
    const user = await currentUser();
    if (!user) return { status: "signed_out" };
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues.find(({ path }) => path.at(-1) === "text");
      return issue ? { status: "invalid", error: issue.message } : { status: "failed" };
    }
    const result = await save(user, parsed.data);
    revalidatePath("/projects", "layout");
    return result;
  } catch (error) {
    log.error(`interview.${name}`, { error });
    return { status: "failed" };
  }
}

type Saved = { data: string | null; error: { message: string } | null };
/** What a database function answered. */
export function status({ data, error }: Saved) {
  if (error) throw new Error(error.message);
  return data as "ok" | "stale" | "limited";
}
