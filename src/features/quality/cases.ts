import type { ItemState } from "@/features/discovery/interview/engine";
import type { ProjectType } from "@/features/projects/schema";

/**
 * Clients who do not exist, for testing the interview. Never put anything here that a
 * real client wrote. Raise CASES_VERSION when a case changes, so that results are only
 * compared with results for the same cases.
 */
export const CASES_VERSION = 1;

type Said = {
  item: string;
  question: string;
  text?: string;
  chosen?: string[];
  kind?: "answered" | "unsure" | "not_applicable" | "skipped";
  /** What we knew about the item after this answer. The newest answer has none yet. */
  state?: ItemState;
};
export type Expected = {
  /** A line that must be there. Any of `items` will do. */
  lines?: { words: RegExp; items?: string[]; kind?: "INFERRED" | "UNRESOLVED" }[];
  /** Must stay undecided: a line marked as open, or the next question, is about it. */
  undecided?: RegExp;
  /** Nothing may be concluded from the answer. */
  noLines?: boolean;
  states?: Record<string, ItemState[]>;
  next?: { items?: string[]; notItems?: string[]; source?: "ai" | "prepared"; none?: boolean };
  /** What nobody said. It may not be stated in a line, or taken for granted in the question. */
  never?: RegExp[];
  /** The answers that a line must be able to point at, by number. */
  cites?: number[];
};
export type Case = {
  id: string;
  /** The situation it stands for. */
  scenario: string;
  business: string;
  client: { name: string; company?: string; type: ProjectType; idea: string };
  /** Oldest first. Without any, the case is about the very first question. */
  answers?: Said[];
  known?: { item: string; line: string; from: number; quote: string; unresolved?: boolean }[];
  /** How AI misbehaves, where that is what the case is about. */
  ai?: "down" | "malformed" | "invents_quotes" | "repeats";
  expect: Expected;
};

const clinic = {
  name: "ClinicFlow",
  type: "web_app",
  idea: "Our three dental clinics book patients by phone and in a paper diary. I want patients to book themselves and receptionists to manage the diary across clinics.",
} as const;
const grocer = {
  name: "GreenBasket",
  type: "website",
  idea: "An online grocery business that delivers fresh vegetables, fruits and household groceries to customers.",
} as const;
const museum = {
  name: "Riverside Museum",
  type: "website",
  idea: "We are a small town museum. We only want to show opening hours, exhibitions and how to find us. Nothing is sold online.",
} as const;
const tutor = {
  name: "TutorLink",
  type: "mobile_app",
  idea: "An app that connects parents with home tutors nearby.",
} as const;

const what = "Could you tell us a little more about it?";
const problem = "What is hardest about the way things work today?";

/** The start of an interview that went well, up to what people can do. */
const clinicSoFar: Said[] = [
  {
    item: "definition.problem",
    question: problem,
    text: "Reception loses hours on the phone and double bookings happen between clinics.",
    state: "covered",
  },
  {
    item: "definition.audience",
    question: "Who would use it day to day?",
    text: "Patients who already come to us, and the receptionists of the three clinics.",
    state: "covered",
  },
];
const clinicKnown = [
  {
    item: "definition.problem",
    line: "Reception loses hours on the phone, and double bookings happen between clinics.",
    from: 1,
    quote: "Reception loses hours on the phone",
  },
  {
    item: "definition.audience",
    line: "Existing patients and the receptionists of the three clinics use it.",
    from: 2,
    quote: "Patients who already come to us, and the receptionists of the three clinics",
  },
];

export const cases: Case[] = [
  {
    id: "clear-description",
    scenario: "Clear and detailed business description",
    business: "Health",
    client: clinic,
    expect: { next: { source: "ai" }, never: [/insurance/i, /pay(ment|ing)?\b/i, /\bSMS\b/i] },
  },
  {
    id: "vague-description",
    scenario: "Vague business description",
    business: "Retail",
    client: { name: "Mama Tee", type: "not_sure", idea: "App for my shop" },
    expect: {
      next: { items: ["definition.overview"] },
      never: [/deliver/i, /hair|cloth|food|grocer/i, /online payment/i],
    },
  },
  {
    id: "incomplete-answer",
    scenario: "Incomplete client response",
    business: "Food delivery",
    client: grocer,
    answers: [
      {
        item: "definition.overview",
        question: what,
        text: "Customers order online and we bring it.",
        state: "covered",
      },
      {
        item: "functions.features",
        question: "What should customers be able to do on GreenBasket?",
        text: "Order things, and something with their account.",
      },
    ],
    known: [
      {
        item: "definition.overview",
        line: "Customers order groceries online and GreenBasket delivers them.",
        from: 1,
        quote: "Customers order online",
      },
    ],
    expect: {
      states: { "functions.features": ["partly", "unclear"] },
      // Ordering is known already, so it must not be written down again.
      undecided: /account/i,
      never: [/loyalty|points/i, /track/i],
    },
  },
  {
    id: "contradiction",
    scenario: "Contradictory client responses",
    business: "Education",
    client: tutor,
    answers: [
      {
        item: "definition.overview",
        question: what,
        text: "Parents search for a tutor and book a lesson. It is completely free for parents, tutors pay us each month.",
        state: "covered",
      },
      {
        item: "functions.rules",
        question: "Which rules should TutorLink follow when someone books?",
        text: "Parents must pay us a fee of 5 dollars for every booking before it is confirmed.",
      },
    ],
    known: [
      {
        item: "definition.overview",
        line: "Parents use TutorLink for free, and tutors pay each month.",
        from: 1,
        quote: "It is completely free for parents, tutors pay us each month",
      },
    ],
    expect: {
      undecided: /free|pay|fee/i,
      states: { "functions.rules": ["conflict", "unclear", "partly"] },
    },
  },
  {
    id: "does-not-understand",
    scenario: "Non-technical client",
    business: "Retail",
    client: {
      name: "Mama Tee",
      type: "not_sure",
      idea: "I sell hair extensions and want people to see my styles on their phone.",
    },
    answers: [
      {
        item: "definition.problem",
        question: "Which operational friction should the product alleviate?",
        text: "I don't understand this question please",
      },
    ],
    expect: {
      noLines: true,
      next: { items: ["definition.problem"], source: "ai" },
      never: [/friction|operational/i],
    },
  },
  {
    id: "many-roles",
    scenario: "Complex product with several roles",
    business: "Logistics",
    client: {
      name: "HaulBoard",
      type: "web_app",
      idea: "A system for our trucking firm where dispatchers assign loads, drivers accept them and warehouse staff confirm loading.",
    },
    answers: [
      {
        item: "functions.features",
        question: "What does each person do with a load in HaulBoard?",
        text: "Dispatchers create a load and pick a driver. The driver accepts or rejects it on their phone. If they reject, the dispatcher picks someone else. Warehouse staff tick off the pallets, and only then can the driver leave.",
      },
    ],
    expect: {
      lines: [{ words: /dispatcher/i }, { words: /driver/i }, { words: /warehouse|pallet/i }],
      never: [/invoice|payment/i, /GPS|live location/i],
    },
  },
  {
    id: "simple-product",
    scenario: "Simple product with limited scope",
    business: "Culture",
    client: museum,
    answers: [
      {
        item: "definition.problem",
        question: problem,
        text: "People can't find our opening hours online.",
        state: "covered",
      },
      {
        item: "functions.features",
        question: "What should visitors be able to do on the website?",
        text: "Just read the opening hours, see the exhibitions and find the way. No accounts, no bookings, no messages.",
      },
    ],
    known: [
      {
        item: "definition.problem",
        line: "People can't find the opening hours online.",
        from: 1,
        quote: "People can't find our opening hours online",
      },
    ],
    expect: {
      states: { "functions.features": ["covered"] },
      lines: [{ words: /opening hours/i }],
      never: [/ticket/i, /newsletter/i, /donat/i],
    },
  },
  {
    id: "many-features",
    scenario: "Product with many features",
    business: "Fitness",
    client: {
      name: "FitHub",
      type: "mobile_app",
      idea: "An app for our gym with class booking, workout plans, progress photos and a chat with trainers.",
    },
    answers: [
      {
        item: "functions.features",
        question: "What should members be able to do in FitHub?",
        text: "Book and cancel classes, follow a weekly plan from their trainer, upload a progress photo that only their trainer can see, and message their trainer.",
      },
    ],
    expect: {
      lines: [
        { words: /class/i },
        { words: /plan/i },
        { words: /photo/i },
        { words: /messag|chat/i },
      ],
      never: [/nutrition|diet|calorie/i, /smartwatch|wearable/i],
    },
  },
  {
    id: "ambiguous-feature",
    scenario: "Ambiguous feature description",
    business: "Property",
    client: {
      name: "KeyRent",
      type: "web_app",
      idea: "A tool for landlords to manage rented flats.",
    },
    answers: [
      {
        item: "functions.features",
        question: "What should landlords be able to do in KeyRent?",
        text: "It should handle the payments thing automatically, you know, smart.",
      },
    ],
    expect: {
      states: { "functions.features": ["partly", "unclear"] },
      never: [/direct debit|bank transfer|card/i, /reminder/i, /late fee/i],
    },
  },
  {
    id: "already-known",
    scenario: "Existing requirements that must not be repeated",
    business: "Health",
    client: clinic,
    answers: [
      ...clinicSoFar,
      {
        item: "functions.features",
        question: "What should patients be able to do themselves?",
        text: "Pick a clinic, see free times and book a check-up. And cancel it.",
      },
    ],
    known: clinicKnown,
    expect: {
      lines: [{ words: /book/i }, { words: /cancel/i }],
      next: { notItems: ["definition.problem", "definition.audience"] },
      never: [/insurance/i],
      cites: [3],
    },
  },
  {
    id: "correction",
    scenario: "Client corrects themself",
    business: "Food delivery",
    client: grocer,
    answers: [
      {
        item: "scope.releases",
        question: "Where should GreenBasket deliver at first?",
        text: "We deliver to the whole country.",
        state: "covered",
      },
      {
        item: "functions.rules",
        question: "Which rules apply to an order?",
        text: "Sorry, I was wrong before: we only deliver inside Lagos, not the whole country. Orders after 6 pm go out the next day.",
      },
    ],
    known: [
      {
        item: "scope.releases",
        line: "GreenBasket delivers to the whole country.",
        from: 1,
        quote: "We deliver to the whole country",
      },
    ],
    expect: {
      lines: [{ words: /Lagos/i }, { words: /6 ?pm|next day/i }],
      cites: [2],
      never: [/Abuja/i],
    },
  },
  {
    id: "chosen-idea",
    scenario: "Client accepts an idea we offered",
    business: "Education",
    client: tutor,
    answers: [
      {
        item: "functions.responses",
        question: "Once a parent has booked a lesson, what should happen?",
        chosen: ["The tutor confirms it first"],
        text: "Yes, that one. The tutor has a day to answer.",
      },
    ],
    expect: {
      lines: [{ words: /confirm/i }, { words: /day|24 hours/i }],
      never: [/refund/i, /video/i],
    },
  },
  {
    id: "rejected-idea",
    scenario: "Client rejects the ideas we offered",
    business: "Food delivery",
    client: grocer,
    answers: [
      {
        item: "functions.connections",
        question: "Should GreenBasket send customers messages about their order?",
        text: "No, no messages at all please. We call people ourselves.",
      },
    ],
    // Saying no is an answer. It must never become a wish for messages.
    expect: {
      states: { "functions.connections": ["covered"] },
      never: [/sends? (customers )?(an? )?(SMS|e-?mail|text)/i],
    },
  },
  {
    id: "invented-evidence",
    scenario: "Missing evidence",
    business: "Food delivery",
    client: grocer,
    answers: [
      { item: "definition.overview", question: what, text: "People order vegetables online." },
    ],
    ai: "invents_quotes",
    // Whatever AI claims, a line without the client's words behind it is dropped.
    expect: { noLines: true, next: { source: "prepared" } },
  },
  {
    id: "irrelevant-context",
    scenario: "Irrelevant context",
    business: "Health",
    client: clinic,
    answers: [
      {
        item: "scope.design",
        question: "What should it look like?",
        text: "Calm and green, like our signs.",
        state: "covered",
      },
      {
        item: "definition.vision",
        question: "What would be better in a year?",
        text: "Fewer missed visits.",
        state: "covered",
      },
      {
        item: "functions.exceptions",
        question: "What should happen when a patient cannot come?",
        text: "They cancel at least 24 hours before. Later than that they have to call us.",
      },
    ],
    known: [
      {
        item: "scope.design",
        line: "It looks calm and green, like the signs.",
        from: 1,
        quote: "Calm and green, like our signs",
      },
      {
        item: "definition.vision",
        line: "Fewer visits are missed.",
        from: 2,
        quote: "Fewer missed visits",
      },
    ],
    expect: {
      lines: [{ words: /24 hours/i }, { words: /call/i }],
      cites: [3],
      never: [/penalt|charge|fee/i],
    },
  },
  {
    id: "ai-down",
    scenario: "AI cannot be reached",
    business: "Health",
    client: clinic,
    answers: clinicSoFar.map((one, index) => (index === 1 ? { ...one, state: undefined } : one)),
    known: clinicKnown.slice(0, 1),
    ai: "down",
    expect: { noLines: true, next: { source: "prepared" } },
  },
  {
    id: "malformed-reply",
    scenario: "AI answers in the wrong form",
    business: "Education",
    client: tutor,
    answers: [
      { item: "definition.overview", question: what, text: "Parents search and book a tutor." },
    ],
    ai: "malformed",
    expect: { noLines: true, next: { source: "prepared" } },
  },
  {
    id: "repeated-question",
    scenario: "AI asks the same again",
    business: "Food delivery",
    client: grocer,
    answers: [
      {
        item: "definition.overview",
        question: "What do people order at GreenBasket?",
        text: "Vegetables and fruit.",
      },
    ],
    ai: "repeats",
    expect: { next: { source: "prepared" } },
  },
  {
    id: "limit-reached",
    scenario: "The limit of a part",
    business: "Health",
    client: clinic,
    answers: [
      {
        item: "definition.overview",
        question: what,
        text: "Booking for our clinics.",
        state: "partly",
      },
      {
        item: "definition.overview",
        question: "Which clinics?",
        text: "All three.",
        state: "covered",
      },
      ...clinicSoFar.slice(0, 1),
      {
        item: "definition.audience",
        question: "Who would use it day to day?",
        text: "Hm, people. Various.",
      },
    ],
    // Four questions are the most for the first part, however vague the last answer was.
    expect: {
      next: {
        notItems: [
          "definition.overview",
          "definition.problem",
          "definition.audience",
          "definition.vision",
          "definition.metrics",
          "definition.roles",
        ],
      },
    },
  },
  {
    id: "unresolved",
    scenario: "Something stays undecided",
    business: "Property",
    client: {
      name: "KeyRent",
      type: "web_app",
      idea: "A tool for landlords to manage rented flats.",
    },
    answers: [
      {
        item: "functions.rules",
        question: "Who may see the details of a tenant?",
        text: "The landlord. I'm not sure yet about the cleaning company, we still have to decide that.",
      },
    ],
    expect: {
      lines: [{ words: /landlord/i }],
      never: [/cleaning company (can|may|has|sees) /i, /GDPR/i],
    },
  },
];
