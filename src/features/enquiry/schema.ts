import { z } from "zod";
import { emailField } from "@/lib/form";

/** Shared by the form and the server. */
export const enquirySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(100, "Use 100 characters or fewer.")
    .regex(/^[^\r\n]*$/, "Enter your name on one line."),
  email: emailField,
  message: z
    .string()
    .trim()
    .min(1, "Enter your question.")
    .max(4000, "Use 4,000 characters or fewer."),
});

export type Enquiry = z.infer<typeof enquirySchema>;
