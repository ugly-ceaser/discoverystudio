"use server";

import { getProject } from "@/features/projects/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MoveResult } from "../actions";
import { assembleDocument } from "./document-queries";
import { getInterview } from "./queries";
import { run, status } from "./run";
import { approveDocumentSchema } from "./schema";

/** The client's second approval. The document is built again here, and must be the one they read. */
export async function approveDocument(id: string, input: unknown): Promise<MoveResult> {
  return run(
    "approve_document",
    approveDocumentSchema,
    input,
    async (user, { approval, fingerprint }) => {
      const project = await getProject(user.supabase, String(id));
      const interview = project && (await getInterview(user.supabase, project.id));
      const now = interview && (await assembleDocument(project, interview));
      if (!now || now.approval !== approval || now.fingerprint !== fingerprint)
        return { status: "stale" };
      return {
        status: status(
          await createAdminClient().rpc("approve_document", {
            p_project: project.id,
            p_user: user.id,
            p_approval: approval,
            p_content: now.content,
          }),
        ),
      };
    },
  );
}
