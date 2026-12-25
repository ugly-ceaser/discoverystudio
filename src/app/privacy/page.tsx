import type { Metadata } from "next";
import Link from "next/link";
import { TextPage, type TextSection } from "@/components/shell/text-page";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Discovery Studio saves about you, how long we keep it and how to delete it.",
};

const link = "font-semibold underline underline-offset-4";

// The periods match supabase/migrations/20261225000100_deletion.sql.
const sections: TextSection[] = [
  {
    title: "What we save",
    items: [
      "Your email address, your ideas, your answers and the documents we make from them.",
      "Your project’s name, and your company and role if you give them.",
      "What you paid, when, and Paystack’s reference. We never see your card.",
      "The messages you send from our contact page, with your name and email address.",
      "A coded form of your internet address, which helps us stop spam.",
    ],
  },
  {
    title: "Why we use it",
    items: [
      "To write your Product Blueprint with you, and email it to you. You agree to this before you start.",
      "To take your payment, answer your messages and keep the site safe.",
      "We don’t sell your information or use it for adverts.",
    ],
  },
  {
    title: "Your idea stays yours",
    text: "Your ideas and documents belong to you. We never sell them, show them to other clients or use them ourselves.",
  },
  {
    title: "What our team can see",
    items: [
      "Our team can’t open your idea, answers or documents in our dashboard unless you allow it.",
      "You can allow it on your project’s page when you need help. It lasts 7 days, you can stop it at any time, and you see when we opened your project.",
      "Even then, we can’t change your answers or approve anything for you.",
      "Without it, our team sees only your email address, your project’s name, how far it is, your payments, and how our AI worked on it, such as its steps, topics and cost, but never your words.",
      "Whoever looks after our database could still reach what is stored there. We only do that to fix a fault, or when the law requires it.",
    ],
  },
  {
    title: "Companies that work for us",
    text: "These companies handle some of your information for us, and they may do that outside Nigeria:",
    items: [
      "Vercel runs our website.",
      "Supabase stores your information.",
      "Resend delivers our emails.",
      "OpenAI processes your idea and answers during discovery.",
      "Paystack takes your payment, and gets your email address and the amount.",
    ],
  },
  {
    title: "How long we keep it",
    items: [
      "We delete a project, with its answers and documents, one month after you last open it. We email you two weeks before. Open the project and it stays.",
      "If you never open the link we email you, we delete your idea after one month.",
      "We delete your account once it has no projects and you haven’t signed in for one month.",
      "We delete messages from our contact page after one month. The email that brings a message to our team can stay in our inbox for longer.",
      "We keep the amount, date and reference of each payment for our accounts, without your project.",
    ],
  },
  {
    title: "Deleting it sooner",
    text: (
      <>
        You can delete a project yourself in{" "}
        <Link href="/projects" className={link}>
          your projects
        </Link>
        . It goes straight away and we can’t bring it back. You can also{" "}
        <Link href="/contact" className={link}>
          ask us to delete it
        </Link>{" "}
        and we’ll do it within two weeks, once we know the request comes from you. The companies we
        work with may keep copies for a short time after that.
      </>
    ),
  },
  {
    title: "In your browser",
    text: "We use cookies only to keep you signed in and to remember that you’ve been here before. An answer you haven’t saved yet stays in your own browser until you save it or sign out.",
  },
  {
    title: "Your rights",
    text: (
      <>
        You can ask to see, correct or delete what we hold about you, get a copy of it, or withdraw
        your consent.{" "}
        <Link href="/contact" className={link}>
          Send us a message
        </Link>{" "}
        If you’re not happy with our answer, you can complain to the Nigeria Data Protection
        Commission.
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <TextPage
      title="Privacy"
      intro={`Discovery Studio is run by ${BUSINESS.name}, a business name registered in Nigeria (number ${BUSINESS.number}), based in ${BUSINESS.place}. This page was last changed on 25 December 2026.`}
      sections={sections}
    />
  );
}
