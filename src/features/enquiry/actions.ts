"use server";

import { emailEnv } from "@/lib/env";
import { checkForm, type FieldErrors } from "@/lib/form";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/server/email/send";
import { enquiryEmail } from "@/server/email/templates";
import { visitorHash } from "@/server/visitor";
import { enquirySchema, type Enquiry } from "./schema";

export type EnquiryResult =
  { status: "invalid"; errors: FieldErrors<Enquiry> } | { status: "sent" | "limited" | "failed" };

/** Saves a visitor's question and emails it to the team. */
export async function sendEnquiry(input: unknown): Promise<EnquiryResult> {
  const { data, errors } = checkForm(enquirySchema, input);
  if (errors) return { status: "invalid", errors };
  try {
    const admin = createAdminClient();
    const saved = await admin.rpc("record_enquiry", {
      p_name: data.name,
      p_email: data.email,
      p_message: data.message,
      p_ip_hash: await visitorHash(),
    });
    if (saved.error) throw new Error(`Could not save the enquiry: ${saved.error.message}`);
    if (!saved.data) {
      log.warn("enquiry.limited");
      return { status: "limited" };
    }
    await sendEmail({
      to: emailEnv().TEAM_EMAIL,
      replyTo: { name: data.name, address: data.email },
      ...enquiryEmail(data),
    });
    const { error } = await admin
      .from("enquiries")
      .update({ sent_at: new Date().toISOString() })
      .eq("id", saved.data);
    if (error) log.error("enquiry.mark_sent", { error: error.message });
    return { status: "sent" };
  } catch (error) {
    log.error("enquiry.send", { error });
    return { status: "failed" };
  }
}
