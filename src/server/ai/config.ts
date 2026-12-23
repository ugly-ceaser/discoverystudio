/** Starting values. Set the final ones after testing with sample answers. */
export const AI = {
  /** Luna does the everyday work. Choose Terra only where Luna is not good enough. */
  models: { luna: "gpt-6-luna", terra: "gpt-6.1-terra" },
  reasoning: "low",
  /** For the whole request, including the retry. */
  deadlineMs: 15_000,
  /** Replies usually take 1 to 5 seconds. Giving up on a stalled one leaves time to retry. */
  attemptMs: 8_000,
  /** One call, plus one retry. */
  maxAttempts: 2,
  /** A retry with less time than this would only fail again. */
  minAttemptMs: 3_000,
  retryDelayMs: 300,
  maxInputBytes: 60_000,
  /** Includes the tokens the model uses to think. */
  maxOutputTokens: 4_000,
  /** The most AI use one project can make, input and output together. */
  projectTokenBudget: 200_000,
} as const;
