import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PublicPage } from "@/components/shell/public-page";
import { resumePath } from "@/features/projects/queries";
import { SignInForm } from "@/features/start/sign-in-form";
import { currentUser } from "@/server/auth";

export const metadata: Metadata = {
  title: "Continue your project",
  description: "Get a sign-in link by email and carry on where you left off.",
};

export default async function SignInPage() {
  const user = await currentUser();
  if (user) redirect(await resumePath(user.supabase));
  return (
    <PublicPage>
      <main className="max-w-lg py-14 sm:py-20">
        <SignInForm />
        <p className="mt-10">
          New here?{" "}
          <Link href="/#idea" className="font-semibold underline underline-offset-4">
            Start with your idea
          </Link>
        </p>
      </main>
    </PublicPage>
  );
}
