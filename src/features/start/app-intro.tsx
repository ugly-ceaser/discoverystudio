import { AnswerArt, CheckedPageArt, LetterArt } from "@/components/brand/art";
import { ButtonLink } from "@/components/ui/button";
import { dollars } from "@/lib/money";
import { getUsdCents } from "@/server/pay/price";

const steps = [
  {
    title: "Say it your way",
    detail:
      "We ask one simple question at a time. Answer in your own words. You don’t need technical ones.",
    Art: AnswerArt,
  },
  {
    title: "Check every requirement",
    detail:
      "Each one sits beside the words it came from. Change it, reject it or approve it. You decide.",
    Art: CheckedPageArt,
  },
  {
    title: "Get your Product Blueprint by email",
    detail: "It arrives as a PDF, ready to share with the people who will build it.",
    Art: LetterArt,
  },
];

/** For people who reach sign-in before they know what the app does. */
export async function AppIntro() {
  const price = await getUsdCents();
  return (
    <section className="daylight">
      <div className="mx-auto w-full max-w-6xl px-5 pt-20 pb-20 sm:px-10 sm:pt-28 sm:pb-28">
        <h2 className="max-w-3xl text-4xl leading-tight sm:text-5xl">
          New here? Get the product in your head written down
        </h2>
        <ol className="mt-14 grid gap-12 sm:mt-20 md:grid-cols-3 md:gap-10">
          {steps.map((step) => (
            <li key={step.title}>
              <step.Art />
              <h3 className="mt-6 text-2xl leading-snug">{step.title}</h3>
              <p className="mt-2 text-lg leading-relaxed">{step.detail}</p>
            </li>
          ))}
        </ol>
        <div className="mt-16 flex flex-col items-start gap-x-10 gap-y-6 sm:mt-24 md:flex-row md:items-center">
          <ButtonLink href="/#idea" className="min-h-14 w-full px-10 text-lg sm:w-auto">
            Start with your idea
          </ButtonLink>
          <p className="text-lg leading-relaxed">
            {price === null ? null : (
              <strong className="block text-2xl tracking-tight">
                {dollars(price)} for each Product Blueprint
              </strong>
            )}
            You pay after you’ve approved your requirements.
          </p>
        </div>
      </div>
    </section>
  );
}
