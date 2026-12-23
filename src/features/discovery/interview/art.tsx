import { AnswerArt, EnvelopeArt, PrioritiesArt, ScreenArt } from "@/components/brand/art";

const RequestArt = ({ className }: { className?: string }) => (
  <EnvelopeArt badge="tick" className={className} />
);

/** One picture for each stage, in order. */
export const stageArt = [AnswerArt, ScreenArt, RequestArt, PrioritiesArt];
