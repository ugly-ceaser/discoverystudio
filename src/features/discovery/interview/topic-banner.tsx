import { stageArt } from "./art";
import { stages, type Category } from "./categories";

/** The topic being discussed, large enough to keep one's place at a glance. */
export function TopicBanner({ category }: { category: Category }) {
  const Art = stageArt[stages.findIndex(({ title }) => title === category.stage)] ?? stageArt[0]!;
  return (
    <section
      aria-label="Topic"
      className="bg-pine flex items-center justify-between gap-8 overflow-hidden rounded-md px-6 py-6 text-white sm:px-8 sm:py-8"
    >
      {/* The key plays the entrance again for each new topic. */}
      <div key={category.key} className="min-w-0">
        <p className="text-sm font-semibold">{category.stage}</p>
        <p className="question-in mt-1 text-[clamp(2.125rem,7.2cqi,4.25rem)] leading-[1.04] font-bold tracking-[-0.035em] text-balance">
          {category.title}
        </p>
        <p className="mt-3 max-w-xl leading-relaxed sm:text-lg">
          <span className="font-semibold">What we hope to find:</span>{" "}
          {category.find.charAt(0).toLowerCase() + category.find.slice(1)}
        </p>
      </div>
      {/* Green and white trade places, because the drawing sits on green here. */}
      <Art className="hidden size-28 shrink-0 [--color-pine:#fff] [--color-white:#0f3d3e] @lg:block @3xl:size-40" />
    </section>
  );
}
