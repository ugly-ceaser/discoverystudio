import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/shell/public-page";

export const metadata: Metadata = {
  title: "Consent form",
  description: "What Discovery Studio saves when you start discovery, and why.",
};

// Changing what people agree to? Also change CONSENT_VERSION in features/start/schema.ts.
const sections = [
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
      "To email your private link and your finished PRD.",
      "To turn your answers into requirements for you to approve, with help from AI.",
    ],
  },
  {
    title: "Who handles it for us",
    items: [
      "Supabase stores your information.",
      "Resend delivers our emails.",
      "OpenAI processes your answers during discovery.",
    ],
  },
];

export default function ConsentPage() {
  return (
    <PublicPage>
      <main className="max-w-2xl py-14 sm:py-20">
        <h1 className="text-4xl leading-tight sm:text-6xl">Consent form</h1>
        <p className="mt-6 text-lg leading-relaxed">
          When you tick the box to start discovery, you agree to the following.
        </p>
        {sections.map((section) => (
          <section key={section.title} className="mt-10">
            <h2 className="text-2xl">{section.title}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-lg leading-relaxed">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <section className="mt-10">
          <h2 className="text-2xl">Changing your mind</h2>
          <p className="mt-3 text-lg leading-relaxed">
            You can withdraw your consent and ask us to delete your information at any time.{" "}
            <Link href="/contact" className="font-semibold underline underline-offset-4">
              Send us a message
            </Link>
          </p>
        </section>
      </main>
    </PublicPage>
  );
}
