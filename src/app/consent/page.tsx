import type { Metadata } from "next";
import Link from "next/link";
import { TextPage, type TextSection } from "@/components/shell/text-page";

export const metadata: Metadata = {
  title: "Consent form",
  description: "What Discovery Studio saves when you start discovery, and why.",
};

const link = "font-semibold underline underline-offset-4";

// Changing what people agree to? Also change CONSENT_VERSION in features/start/schema.ts.
const sections: TextSection[] = [
  {
    title: "What we save",
    items: [
      "Your email address.",
      "Your idea, and the answers you give during discovery, exactly as you type them.",
      "The date you agreed, and a coded form of your internet address that helps us stop spam.",
    ],
  },
  {
    title: "What we use it for",
    items: [
      "To email your private link and your finished Product Blueprint.",
      "To turn your answers into requirements for you to approve, with help from AI.",
    ],
  },
  {
    title: "Who handles it for us",
    items: [
      "Vercel runs our website.",
      "Supabase stores your information.",
      "Resend delivers our emails.",
      "OpenAI processes your answers during discovery.",
      "Paystack takes your payment.",
    ],
  },
  {
    title: "How long we keep it",
    text: (
      <>
        We delete a project one month after you last open it. We email you two weeks before that.{" "}
        <Link href="/privacy" className={link}>
          Read our privacy page
        </Link>
      </>
    ),
  },
  {
    title: "Changing your mind",
    text: (
      <>
        You can withdraw your consent at any time. Delete your project yourself from your list of
        projects, or ask us to do it.{" "}
        <Link href="/contact" className={link}>
          Send us a message
        </Link>
      </>
    ),
  },
];

export default function ConsentPage() {
  return (
    <TextPage
      title="Consent form"
      intro="When you tick the box to start discovery, you agree to the following."
      sections={sections}
    />
  );
}
