import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/shell/public-page";
import { EnquiryForm } from "@/features/enquiry/enquiry-form";

export const metadata: Metadata = {
  title: "Ask us a question",
  description: "Need help with Discovery Studio? Send the team a question.",
};

export default function ContactPage() {
  return (
    <PublicPage className="daylight">
      <main className="grid gap-12 py-14 sm:py-24 lg:grid-cols-[1fr_1.35fr] lg:gap-20">
        <div>
          <h1 className="text-4xl leading-tight sm:text-6xl">Ask us a question</h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed">
            Stuck, or not sure Discovery Studio is right for you? The team will reply by email.
          </p>
          <p className="mt-4 max-w-md text-lg leading-relaxed">
            Ready to begin?{" "}
            <Link href="/#idea" className="font-semibold underline underline-offset-4">
              Start with your idea
            </Link>
          </p>
        </div>
        <EnquiryForm />
      </main>
    </PublicPage>
  );
}
