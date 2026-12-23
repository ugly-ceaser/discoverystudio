import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PlayOnView } from "@/components/ui/play-on-view";
import { Logo } from "@/components/brand/logo";
import { DawnCanvas } from "@/features/landing/dawn-canvas";
import { resumePath } from "@/features/projects/queries";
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
    <main className="three-colors">
      <div className="grid lg:min-h-svh lg:grid-cols-[1fr_1.05fr]">
        <div className="flex flex-col px-5 pb-16 sm:px-10 lg:pl-[max(2.5rem,calc((100vw-72rem)/2+2.5rem))]">
          <header className="py-6">
            <Link href="/" aria-label="Discovery Studio home">
              <Logo />
            </Link>
          </header>
          <div className="my-auto max-w-lg pt-10 sm:pt-14 lg:pt-0">
            <SignInForm returning={returning} />
            <p className="mt-8">
              {returning ? "Have another idea?" : "New here?"}{" "}
              <Link href="/#idea" className="font-semibold underline underline-offset-4">
                {returning ? "Start a new project" : "Start with your idea"}
              </Link>
            </p>
          </div>
        </div>
        <div className="dawn relative isolate flex flex-col justify-center overflow-hidden px-5 pt-14 pb-24 sm:px-10">
          <DawnCanvas />
          <PlayOnView>
            <WordsToPrd />
          </PlayOnView>
        </div>
      </div>
      {!returning && <AppIntro />}
    </main>
  );
}
