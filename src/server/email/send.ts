import "server-only";

import { createTransport, type Transporter } from "nodemailer";
import { emailEnv } from "@/lib/env";
import { log } from "@/lib/log";
import type { Email } from "./templates";

let transport: Transporter | undefined;

function getTransport() {
  const env = emailEnv();
  const implicitTls = env.SMTP_PORT === 465;
  return (transport ??= createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: implicitTls,
    // Never send the password over an unencrypted connection.
    requireTLS: Boolean(env.SMTP_USER) && !implicitTls,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS ?? "" } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  }));
}

/** The only way Discovery Studio sends email. Throws if the mail server does not accept the message. */
export async function sendEmail({
  to,
  replyTo,
  ...email
}: Email & {
  to: string;
  replyTo?: { name: string; address: string };
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}) {
  try {
    await getTransport().sendMail({ from: emailEnv().SMTP_FROM, to, replyTo, ...email });
  } catch (error) {
    // Mail server messages often repeat the address, so only the codes are logged.
    const { code, responseCode } = error as { code?: string; responseCode?: number };
    log.error("email.send", { code, responseCode });
    throw new Error("The email was not sent.");
  }
}
