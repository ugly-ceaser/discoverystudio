import { longDate } from "@/lib/date";

export type Email = { subject: string; text: string; html: string };

type Content = {
  subject: string;
  title: string;
  body: string;
  action?: { label: string; href: string };
  note: string;
};

const PINE = "#0f3d3e";
const YELLOW = "#ffd23f";
const font = "font-family:'Schibsted Grotesk',Helvetica,Arial,sans-serif";

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** One layout for every Discovery Studio email. Tables and inline styles, because mail apps need them. */
function render({ subject, title, body, action, note }: Content): Email {
  const button = action
    ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${YELLOW};border-radius:8px">
<a href="${escapeHtml(action.href)}" style="display:inline-block;padding:15px 28px;font-size:17px;font-weight:700;color:${PINE};text-decoration:none;${font}">${escapeHtml(action.label)}</a>
</td></tr></table>`
    : "";
  const link = action ? `${action.label}:\n${action.href}\n\n` : "";
  return {
    subject,
    text: `${title}\n\n${body}\n\n${link}${note}\n\nDiscovery Studio\n`,
    html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;background:#ffffff;color:${PINE};${font}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td align="center" style="padding:32px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="background:${PINE};padding:20px 32px;border-radius:12px 12px 0 0;color:#ffffff;font-size:20px;font-weight:700;${font}">discovery studio<span style="color:${YELLOW}">.</span></td></tr>
<tr><td style="border:1px solid ${PINE};border-top:0;border-radius:0 0 12px 12px;padding:36px 32px;${font}">
<h1 style="margin:0 0 16px;font-size:28px;line-height:1.2;color:${PINE}">${escapeHtml(title)}</h1>
<p style="margin:0 0 28px;font-size:17px;line-height:1.6;white-space:pre-line;color:${PINE}">${escapeHtml(body)}</p>
${button}
<p style="margin:28px 0 0;font-size:14px;line-height:1.6;color:${PINE}">${escapeHtml(note)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  };
}

/**
 * Anyone can type any address into the form, so this never repeats the name or
 * idea they typed. Otherwise the form could send strangers' messages for them.
 */
export function startEmail(link: string) {
  return render({
    subject: "Start your product discovery",
    title: "Your idea is saved",
    body: "Open your private link to confirm your email address and start discovery.",
    action: { label: "Start discovery", href: link },
    // Matches auth.email.otp_expiry in supabase/config.jsonc.
    note: "This link works once and lasts for 1 hour. If you didn’t ask for it, ignore this email.",
  });
}

/** For someone coming back, or whose first link was used or ran out. */
export function signInEmail(link: string) {
  return render({
    subject: "Continue your product discovery",
    title: "Pick up where you left off",
    body: "Everything you’ve saved is waiting. Open your private link to sign in.",
    action: { label: "Continue discovery", href: link },
    note: "This link works once and lasts for 1 hour. If you didn’t ask for it, ignore this email.",
  });
}

/** Comes with the PDF. The document's name stays out of it, like in every other email. */
export function documentEmail(link: string) {
  return render({
    subject: "Your product requirements document",
    title: "Your document is ready",
    body: "Thank you for your payment. The PDF is attached. It says exactly what you approved, and you can hand it to the people who will build your product.",
    action: { label: "Open it in your account", href: link },
    note: "Save the PDF somewhere safe. We delete a project one month after you last open it, and email you two weeks before. Paystack sends your receipt in a separate email.",
  });
}

/** Two weeks before a project goes. Its owner has confirmed this address, so it may be named. */
export function deletionEmail({
  link,
  name,
  on,
}: {
  link: string;
  name: string | null;
  on: string;
}) {
  const project = name ? `“${name}”` : "your unnamed project";
  return render({
    subject: "We’re about to delete your project",
    title: `Your project will be deleted after ${longDate(on)}`,
    body: `You haven’t opened ${project} for a while. After that date we’ll delete it, with your idea, your answers and your document.\n\nWant to keep it? Open it by then and it stays. If you paid for a PDF, you can also download it there.`,
    action: { label: "Open my project", href: link },
    note: "Don’t need it any more? Then you don’t have to do anything.",
  });
}

/** Goes to the team only. Replying answers the visitor. */
export function enquiryEmail({
  name,
  email,
  message,
}: Record<"name" | "email" | "message", string>) {
  return render({
    subject: "New question from the website",
    title: `${name} asked a question`,
    body: message,
    note: `Reply to this email to answer ${email}.`,
  });
}
