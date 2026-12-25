import { stageArt } from "./art";
import { firstStages, parts, type Category } from "./categories";

/**
 * What the question is about, large enough to keep one's place at a glance, and low
 * enough to leave the question and its answers on the same screen.
 */
export function TopicBanner({ category, area }: { category: Category; area: string | null }) {
  const at = area
    ? parts.indexOf(category)
    : firstStages.findIndex((stage) => stage === category.stage);
  const Art = stageArt[at] ?? stageArt[0]!;
  return (
    <section
      aria-label="Topic"
      className="bg-pine flex items-center justify-between gap-6 overflow-hidden rounded-md px-5 py-4 text-white sm:px-7 sm:py-5"
    >
      {/* The key plays the entrance again for each new topic. */}
      <div key={area ?? category.key} className="min-w-0">
        <p className="text-sm font-semibold">
          {area ? `${category.stage}: ${category.title}` : category.stage}
        </p>
        <p className="question-in mt-0.5 text-[clamp(1.625rem,5.4cqi,3rem)] leading-[1.08] font-bold tracking-[-0.03em] text-balance">
          {area ?? category.title}
        </p>
      </div>
      {/* Green and white trade places, because the drawing sits on green here. */}
      <Art className="hidden size-20 shrink-0 [--color-pine:#fff] [--color-white:#0f3d3e] @lg:block @3xl:size-24" />
    </section>
  );
}
