import type { Metadata } from "next";
import Link from "next/link";
import { TextPage, type TextSection } from "@/components/shell/text-page";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = {
  title: "Refunds",
  description:
    "What you get when you pay for a Product Blueprint, and why payments are not refunded.",
};

const link = "font-semibold underline underline-offset-4";

const sections: TextSection[] = [
  {
    title: "Before you pay",
    items: [
      "You can read your whole document on our website for free.",
      "You approve every requirement yourself, and nobody can pay before that.",
      "Your payment is for the PDF of the version you approved. A later version is a new payment.",
    ],
  },
  {
    title: "After you pay",
    text: "We email you the PDF straight away, and you can download it from your project. Because you have the document from that moment, we don’t give refunds.",
  },
  {
    title: "If something goes wrong",
    text: (
      <>
        If the email doesn’t arrive, check your spam folder, then download the PDF from{" "}
        <Link href="/projects" className={link}>
          your projects
        </Link>
        . If you still don’t have it, or you were charged twice for the same version,{" "}
        <Link href="/contact" className={link}>
          send us a message
        </Link>{" "}
        and we’ll put it right.
      </>
    ),
  },
  {
    title: "Keep your PDF safe",
    text: (
      <>
        We delete a project one month after you last open it, and email you two weeks before. After
        that you can’t download the PDF from us again.{" "}
        <Link href="/privacy" className={link}>
          Read our privacy page
        </Link>
      </>
    ),
  },
  { title: "Your rights", text: "Nothing here takes away a right the law gives you." },
];

export default function RefundsPage() {
  return (
    <TextPage
      title="Refunds"
      intro={`You pay ${BUSINESS.name}, the business that runs Discovery Studio. Payments are final once you have your PDF.`}
      sections={sections}
    />
  );
}
