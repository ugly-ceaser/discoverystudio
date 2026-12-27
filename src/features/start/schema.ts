import { z } from "zod";
import { stepSchemas } from "@/features/projects/schema";
import { emailField } from "@/lib/form";

/** Saved with each start, so we can show what the person agreed to. Matches /consent. */
export const CONSENT_VERSION = "2026-12-25.2";

/** Shared by the form and the server. */
export const startSchema = z.object({
  // Only checked, never tidied up: this is the person's original wording.
  idea: z
    .string()
    .max(4000, "Use 4,000 characters or fewer.")
    .refine((text) => text.trim().length > 0, "Tell us your idea first. One sentence is enough."),
  email: emailField,
  consent: z.literal(true, "Tick the box to agree before we send your link."),
});

export type Start = z.infer<typeof startSchema>;

/** Another idea from someone who is signed in: the first setup step comes with it. */
export const newProjectSchema = z.object({
  name: stepSchemas[0].shape.name,
  idea: startSchema.shape.idea,
  consent: z.literal(true, "Tick the box to agree before you go on."),
});

export type NewProject = z.infer<typeof newProjectSchema>;
