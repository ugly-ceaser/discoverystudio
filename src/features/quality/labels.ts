import type { Dimension, Status } from "./score";

/** Every code the quality pages show, in words. */

export const KINDS: Record<string, string> = {
  start_interview: "Writing the first question",
  resume_interview: "Carrying on after a break",
  turn: "Reading an answer and asking the next question",
  read_edit: "Reading a changed answer",
  prepare_review: "Preparing the review",
  explain: "Explaining a question",
  summary: "Writing the summary",
  suggestions: "Writing suggestions",
};

export const OPERATIONS: Record<string, string> = {
  CONTEXT_RETRIEVAL: "Collected what is known",
  KNOWLEDGE_EXTRACTION: "Wrote down what was learned",
  QUESTION_GENERATION: "Wrote a question",
  QUESTION_VALIDATION: "Checked a question",
  RESPONSE_INTERPRETATION: "Read the answer",
  CONTRADICTION_DETECTION: "Looked for contradictions",
  OUTPUT_VALIDATION: "Checked the result",
  FINAL_OUTPUT: "Saved the result",
};

export const RULES: Record<string, string> = {
  questions_in_total: "No interview has more questions than allowed",
  questions_per_part: "No part has more questions than allowed",
  clarifications_per_part: "No part has too many follow-ups",
  follow_ups_in_a_row: "Never too many follow-ups in a row",
  question_not_repeated: "An answered question is never asked again",
  question_has_basis: "Every question comes from the client’s words",
  line_has_evidence: "Every line has the client’s words behind it",
  evidence_is_real: "Every quote was really said",
  confirmed_by_owner: "Only the client confirms a line",
};

export const REASONS: Record<string, string> = {
  already_answered: "The client had already answered it",
  assumes_too_much: "It took something for granted",
  bad_options: "The options were not usable",
  jargon: "It used technical words",
  no_explanation: "The explanation was missing",
  not_grounded: "It didn’t come from the client’s words",
  not_one_question: "It wasn’t one clear question",
  not_useful: "The answer would change nothing",
  off_topic: "It was about something else",
  repeated_meaning: "It asked the same as an earlier question",
  repeated_wording: "It repeated earlier words",
  same_opening: "It began like the question before",
  stiff_wording: "It sounded like a form",
  unchecked: "It could not be checked",
  unsafe_text: "It had a link or code in it",
  wrong_item: "It was about the wrong subject",
};

export const DIMENSIONS: Record<Dimension, string> = {
  groundedness: "Rests on the client’s words",
  relevance: "Fits this business",
  context: "Understood the answers",
  usefulness: "Asks what matters",
  novelty: "Doesn’t repeat itself",
  clarity: "Easy to understand",
};

export const STATUS_NAMES: Record<Status, string> = {
  PASSED: "Passed",
  FAILED: "Failed",
  NEEDS_HUMAN_REVIEW: "Needs a person",
  NOT_EVALUATED: "Not judged",
};

export const VERDICTS = {
  CORRECT: "Right",
  PARTIALLY_CORRECT: "Partly right",
  INCORRECT: "Wrong",
  UNSUPPORTED: "Says something the client didn’t",
  IRRELEVANT: "Beside the point",
  DUPLICATE: "Repeats something",
  MISSING_CONTEXT: "Missed something",
  INCORRECT_CLASSIFICATION: "Filed under the wrong subject",
} as const;
export type Verdict = keyof typeof VERDICTS;

export const SEVERITIES = { low: "Small", medium: "Serious", high: "Would harm a client" } as const;

/** Codes nobody has named yet are shown as they are. */
export const named = (names: Record<string, string>, code: string) => names[code] ?? code;
