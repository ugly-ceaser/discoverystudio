import { LegalLinks } from "@/components/shell/legal-links";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { LinkHint } from "@/components/ui/link-hint";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { DawnCanvas } from "@/features/landing/dawn-canvas";
import { EvidenceDemo } from "@/features/landing/evidence-demo";
import { projectPath } from "@/features/projects/queries";
import { StartForm } from "@/features/start/start-form";
import { dollars } from "@/lib/money";
import { getUsdCents } from "@/server/pay/price";
import { getVisit } from "@/server/visit";

export async function generateMetadata(): Promise<Metadata> {
  const price = await getUsdCents();
  return {
    title: { absolute: "Discovery Studio: get the product in your head clearly written down" },
    description: `Answer simple questions, approve each requirement, and get your Product Blueprint by email.${
      price === null ? "" : ` ${dollars(price)} per document.`
    }`,
  };
}

const wrap = "mx-auto w-full max-w-6xl px-5 sm:px-10";

const steps = [
  { title: "Tell us your idea", detail: "We ask one simple question at a time." },
  { title: "Check we got it right", detail: "See each requirement beside your own words." },
  { title: "Get your Product Blueprint", detail: "We email the PDF as soon as it’s ready." },
];

const headerLinks = {
  new: { href: "/sign-in", label: "Sign in" },
  returning: { href: "/sign-in", label: "Continue your project" },
  active: { href: "/projects", label: "Your projects" },
};

/** What a signed-in client does next. */
function nextStep(project: { name: string | null; steps_done: number; discovery: string | null }) {
  const steps = ["name your project", "tell us what you’re building", "tell us about you"];
  const setup = steps[project.steps_done];
  if (setup) return { message: `Next, ${setup}.`, action: "Continue" };
  if (project.discovery === "review") {
    return { message: "Your answers are in.", action: "See your answers" };
  }
  return project.discovery
    ? { message: "Carry on from the question where you stopped.", action: "Continue" }
    : { message: "You’re ready for your first question.", action: "Continue" };
}

export default async function HomePage() {
  const [visit, cents] = await Promise.all([getVisit(), getUsdCents()]);
  const price = cents === null ? null : dollars(cents);
  const link = headerLinks[visit.kind];
  const project = visit.kind === "active" ? visit.project : null;
  const next = project && nextStep(project);
  return (
    <div className="three-colors">
      <main>
        <section className="dawn relative isolate flex min-h-svh flex-col overflow-hidden">
          <DawnCanvas />
          <div className={`${wrap} on-pine flex items-center justify-between gap-4 py-6`}>
            <Logo reversed />
            <Link
              href={link.href}
              className="relative inline-flex min-h-11 items-center font-semibold text-white underline-offset-4 hover:underline"
            >
              {link.label}
              <LinkHint />
            </Link>
          </div>
          <div
            className={`${wrap} flex flex-1 flex-col items-center justify-between pt-10 pb-24 text-center sm:pt-[clamp(0.5rem,16svh-5.5rem,6rem)] sm:pb-[clamp(2rem,24svh-7rem,7rem)]`}
          >
            <div
              data-sky
              className="focus-in mb-24 text-white sm:mb-[clamp(3.5rem,30svh-8rem,10rem)]"
            >
              {project && next ? (
                <>
                  <h1 className="text-[clamp(2.5rem,12vw,3.75rem)] leading-[1.06] tracking-[-0.04em] text-white sm:text-[clamp(2.75rem,min(7vw,11.5svh),5.75rem)]">
                    Welcome back
                  </h1>
                  <p className="mx-auto mt-5 max-w-xl text-xl leading-relaxed text-balance break-words">
                    {project.name ?? "Your idea"} is saved. {next.message}
                  </p>
                  <ButtonLink
                    href={projectPath(project)}
                    variant="secondary"
                    className="mt-8 min-h-14 border-white px-10 text-lg"
                  >
                    {next.action}
                  </ButtonLink>
                </>
              ) : (
                <>
                  <h1 className="text-[clamp(2.25rem,10.5vw,3.75rem)] leading-[1.06] tracking-[-0.04em] text-white sm:text-[clamp(2.75rem,min(7vw,11.5svh),5.75rem)]">
                    The product in your head, <span className="lg:block">clearly written down</span>
                  </h1>
                  <p className="mt-6 text-[1.75rem] leading-tight font-bold tracking-[-0.02em] sm:text-[clamp(1.75rem,4.8svh,2.75rem)]">
                    Your Product Blueprint
                    {price ? (
                      <>
                        {" "}
                        for <span className="text-highlight">{price}</span>
                      </>
                    ) : null}
                  </p>
                  <p className="mx-auto mt-3 max-w-xs text-base leading-relaxed text-balance sm:max-w-none">
                    <span className="sm:block">
                      Answer simple questions, approve every requirement,{" "}
                    </span>
                    <span className="sm:block">and get a clear plan you can share, by email.</span>
                  </p>
                </>
              )}
            </div>
            <StartForm label={project ? "Have another idea?" : undefined} />
          </div>
        </section>

        <section className={`${wrap} py-20 sm:py-32`}>
          <h2 className="mb-14 max-w-2xl text-4xl leading-tight sm:mb-20 sm:text-6xl">
            See the words behind every requirement
          </h2>
          <EvidenceDemo />
        </section>

        <div className="daylight">
          <section
            className={`${wrap} grid gap-10 py-20 sm:py-32 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-20`}
          >
            <h2 className="text-4xl leading-tight sm:text-5xl">
              {price ? (
                <>
                  <span
                    className={`focus-on-scroll block leading-[0.8] tracking-[-0.07em] ${
                      // A longer price has to fit beside the steps too.
                      price.length > 2
                        ? "text-[clamp(5rem,15vw,11rem)]"
                        : "text-[clamp(9rem,28vw,21rem)]"
                    }`}
                  >
                    {price}
                  </span>
                  <span className="mt-8 block">for each Product Blueprint</span>
                </>
              ) : (
                "How it works"
              )}
            </h2>
            <div>
              <ol className="list-decimal space-y-7 pl-8 text-2xl leading-snug font-bold tracking-tight">
                {steps.map((step) => (
                  <li key={step.title} className="pl-2">
                    {step.title}
                    <p className="mt-1 text-base leading-relaxed font-normal tracking-normal">
                      {step.detail}
                    </p>
                  </li>
                ))}
              </ol>
              <a
                href="#idea"
                className={buttonClasses(
                  "primary",
                  "mt-10 min-h-13 w-full px-8 text-base sm:w-auto",
                )}
              >
                Start discovery
              </a>
            </div>
          </section>
        </div>
      </main>

      <footer className="bg-highlight">
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-4 py-10`}>
          <span className="text-xl font-bold tracking-tight">discovery studio</span>
          <Link
            href="/contact"
            className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
          >
            Need help? Ask us a question
          </Link>
        </div>
        <div className={`${wrap} pb-8`}>
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
}
