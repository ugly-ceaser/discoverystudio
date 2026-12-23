import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { resumePath } from "@/features/projects/queries";
import { SplitPage } from "@/components/shell/split-page";
import { AppIntro } from "@/features/start/app-intro";
import { SignInForm } from "@/features/start/sign-in-form";
import { WordsToPrd } from "@/features/start/words-to-prd";
import { currentUser } from "@/server/auth";
import { isReturning } from "@/server/visit";

export const metadata: Metadata = {
  title: "Continue your project",
  description: "Get a sign-in link by email and carry on where you left off.",
};

export default async function SignInPage() {
  const user = await currentUser();
  if (user) redirect(await resumePath(user.supabase));
  const returning = await isReturning();
  return (
    <SplitPage picture={<WordsToPrd />} below={!returning && <AppIntro />}>
      <SignInForm title={returning ? "Welcome back" : "Continue your project"} />
      <p className="mt-8">
        {returning ? "Have another idea?" : "New here?"}{" "}
        <Link href="/#idea" className="font-semibold underline underline-offset-4">
          {returning ? "Start a new project" : "Start with your idea"}
        </Link>
      </p>
    </SplitPage>
  );
}
