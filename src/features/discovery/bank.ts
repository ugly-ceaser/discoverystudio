/**
 * The prepared questions. They need no AI, so discovery works even when AI is down.
 * Questions already asked keep their wording. When you change this list, raise BANK_VERSION.
 * Never reuse a key for a different question.
 */
export const BANK_VERSION = 1;

export type BankQuestion = {
  key: string;
  topic: string;
  text: string;
  hint?: string;
  /** Pick one of these instead of typing. */
  options?: string[];
};

export const bank: BankQuestion[] = [
  {
    key: "business_1",
    topic: "business_context",
    text: "What does your business or project do, and who do you serve?",
    hint: "A few sentences is plenty.",
  },
  {
    key: "business_2",
    topic: "business_context",
    text: "Why do you want to build this now?",
    hint: "For example, something changed, or a problem got too big to ignore.",
  },
  {
    key: "users_1",
    topic: "users",
    text: "Who will use it? List every kind of person you can think of.",
    hint: "For example customers, staff and a manager.",
  },
  {
    key: "users_2",
    topic: "users",
    text: "What does each kind of person need to do, and is there anything they should not see or change?",
  },
  {
    key: "problem_1",
    topic: "problem_goals",
    text: "What goes wrong today, or what is harder than it should be?",
    hint: "A real example helps.",
  },
  {
    key: "problem_2",
    topic: "problem_goals",
    text: "If this works well, what will be different for you and the people you serve?",
  },
  {
    key: "process_1",
    topic: "current_process",
    text: "How do you handle this today? Walk us through it step by step.",
    hint: "If you don’t do it at all yet, say so.",
  },
  {
    key: "process_2",
    topic: "current_process",
    text: "Which tools, spreadsheets or paper do you use for it now, and what must we keep?",
  },
  {
    key: "features_1",
    topic: "core_features",
    text: "What must people be able to do with it?",
    hint: "Put one thing on each line. Short is fine.",
  },
  {
    key: "features_2",
    topic: "core_features",
    text: "Take the most important one. What happens from start to finish?",
  },
  {
    key: "features_3",
    topic: "core_features",
    text: "What could go wrong along the way, and what should happen then?",
    hint: "For example, a payment fails or someone cancels.",
  },
  {
    key: "data_1",
    topic: "data_content",
    text: "What information will it store, show or send?",
    hint: "For example orders, photos, prices or reminder messages.",
  },
  {
    key: "data_2",
    topic: "data_content",
    text: "Which of that is private, and who may see it?",
  },
  {
    key: "integrations_1",
    topic: "integrations",
    text: "Does it need to work with anything else, such as payments, email, maps or accounting?",
    hint: "Name the ones you already use, if any.",
  },
  {
    key: "constraints_1",
    topic: "constraints",
    text: "When do you need the first version?",
    options: ["As soon as possible", "Within 3 months", "Within 6 months", "There’s no fixed date"],
  },
  {
    key: "constraints_2",
    topic: "constraints",
    text: "Is there a budget, rule, law or technology the build has to respect?",
  },
  {
    key: "success_1",
    topic: "success_measures",
    text: "How will you know it worked?",
    hint: "Name something you could count or check, such as fewer calls or faster orders.",
  },
  {
    key: "scope_1",
    topic: "scope_priorities",
    text: "What must the first version have on day one?",
  },
  {
    key: "scope_2",
    topic: "scope_priorities",
    text: "What can wait until later, and what have you decided to leave out?",
  },
];
