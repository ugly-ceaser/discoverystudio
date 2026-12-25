import type { ReactNode } from "react";
import { PublicPage } from "./public-page";

export type TextSection = { title: string; items?: string[]; text?: ReactNode };

/** A page people read from top to bottom, such as our policies. */
export function TextPage({
  title,
  intro,
  sections,
}: {
  title: string;
  intro: ReactNode;
  sections: TextSection[];
}) {
  return (
    <PublicPage>
      <main className="max-w-2xl py-14 sm:py-20">
        <h1 className="text-4xl leading-tight sm:text-6xl">{title}</h1>
        <p className="mt-6 text-lg leading-relaxed">{intro}</p>
        {sections.map((section) => (
          <section key={section.title} className="mt-10">
            <h2 className="text-2xl">{section.title}</h2>
            {section.text ? <p className="mt-3 text-lg leading-relaxed">{section.text}</p> : null}
            {section.items ? (
              <ul className="mt-3 list-disc space-y-2 pl-6 text-lg leading-relaxed">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </main>
    </PublicPage>
  );
}
