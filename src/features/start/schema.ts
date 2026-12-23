import { z } from "zod";
import { emailField } from "@/lib/form";

/** Saved with each start, so we can show what the person agreed to. Matches /consent. */
export const CONSENT_VERSION = "2026-12-23";

/** Shared by the form and the server. */
export const startSchema = z.object({
  // Only checked, never tidied up: this is the person's original wording.
  idea: z
    .string()
    .max(4000, "Use 4,000 characters or fewer.")
    .refine((text) => text.trim().length > 0, "Tell us a little about your product."),
  email: emailField,
  consent: z.literal(true, "Tick the box to agree before we send your link."),
});

export type Start = z.infer<typeof startSchema>;
