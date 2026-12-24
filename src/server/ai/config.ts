/** Starting values. Set the final ones after testing with sample answers. */
export const AI = {
  /** Luna does the everyday work. Choose Terra only where Luna is not good enough. */
  models: { luna: "gpt-6-luna", terra: "gpt-6.1-terra" },
  /**
   * US dollars for a million tokens, standard rate, checked 2026-12-23. Used for the
   * estimate in the call log. Without a price, the log has no estimate.
   */
  prices: {
    "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
    "gpt-6.1-terra": { input: 1, cached: 0.05, output: 5 },
  } as Record<string, { input: number; cached: number; output: number }>,
  reasoning: "low",
  /** For the whole request, including the retry. */
  deadlineMs: 15_000,
  /** Replies usually take 1 to 6 seconds. Giving up on a stalled one leaves time to retry. */
  attemptMs: 10_000,
  /** For long texts, such as suggestions. Within the 60 seconds a page may take. */
  long: { deadlineMs: 50_000, attemptMs: 40_000 },
  /** One call, plus one retry. */
  maxAttempts: 2,
  /** A retry with less time than this would only fail again. */
  minAttemptMs: 3_000,
  retryDelayMs: 300,
  maxInputBytes: 60_000,
  /** Includes the tokens the model uses to think. */
  maxOutputTokens: 4_000,
  /**
   * The most AI use one project can make, input and output together. A full interview
   * of 40 questions is expected to use about 280,000. The most this can cost with Luna is $0.25.
   */
  projectTokenBudget: 500_000,
} as const;
