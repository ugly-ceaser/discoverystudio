/**
 * What an interview must learn, category by category. Every question names one of
 * these items, so asking the same thing in new words still counts as asking again.
 * Changing the items or limits? Raise INTERVIEW_VERSION: sessions keep the version they started with.
 */
export const INTERVIEW_VERSION = 2;

/** Saved with each session. The database enforces them too. */
export const LIMITS = {
  total: 40,
  /** Each category, including clarifications. */
  category: 5,
  categories: { functionality: 8 } as Record<string, number>,
  /** Questions about an item that was already asked about, for each category. */
  clarifications: 2,
};
export type Limits = typeof LIMITS;

export type PreparedQuestion = { text: string; why: string; suggestions: string[] };
export type Item = {
  key: string;
  title: string;
  /** Without it, the category is not sufficient. */
  must: boolean;
  /** Used when AI is off or its question is refused. Items without one are never asked. */
  question?: PreparedQuestion;
};
export type Category = {
  key: string;
  title: string;
  stage: string;
  /** Shown before discovery starts, and beside each question. */
  asks: string;
  find: string;
  /** Whether AI may suggest skipping it, with evidence. The others matter to every project. */
  canSkip: boolean;
  items: Item[];
};

const must = (
  key: string,
  title: string,
  text: string,
  why: string,
  suggestions: string[],
): Item => ({ key, title, must: true, question: { text, why, suggestions } });
const useful = (key: string, title: string, question?: PreparedQuestion): Item => ({
  key,
  title,
  must: false,
  question,
});

const BUSINESS = "Understanding the business";
const PRODUCT = "Defining the product";
const OPERATIONS = "Understanding operations";
const LIMITS_STAGE = "Limits and requirements";

export const categories: Category[] = [
  {
    key: "business",
    title: "Business overview",
    stage: BUSINESS,
    asks: "What do you do, and why build this now?",
    find: "The setting your product has to work in, and what changed to make this the right time.",
    canSkip: false,
    items: [
      must(
        "business.what",
        "What the business does",
        "What does your business or project do?",
        "It tells us the setting your product has to work in.",
        [
          "We sell products",
          "We provide a service",
          "We run a community or charity",
          "It’s a new idea",
        ],
      ),
      must(
        "business.why_now",
        "Why now",
        "Why do you want to build this now?",
        "Knowing what changed helps us focus on what matters most.",
        [
          "We’re growing and need better tools",
          "The way we work now causes problems",
          "Customers keep asking for it",
          "We’re starting something new",
        ],
      ),
      useful("business.today", "How it works today"),
    ],
  },
  {
    key: "audience",
    title: "Target audience",
    stage: BUSINESS,
    asks: "Who will use it, and what do they come to do?",
    find: "Each kind of person, what they need to get done, and what they should not see or change.",
    canSkip: false,
    items: [
      must(
        "audience.who",
        "Who will use it",
        "Who will use it?",
        "Each kind of person may need different things from it.",
        ["Customers", "Our own staff", "Managers or owners", "Partners or suppliers"],
      ),
      must(
        "audience.needs",
        "What each group needs",
        "What does each kind of person come to do?",
        "It shows us what each person must be able to finish.",
        ["Find information", "Buy or book something", "Manage work or orders", "Talk to someone"],
      ),
      useful("audience.access", "What each group must not see or change", {
        text: "Is there anything some people should not be able to see or change?",
        why: "It decides who gets which kind of access.",
        suggestions: [
          "Customers see only their own details",
          "Staff can’t see money or reports",
          "Only managers can change settings",
          "Everyone can see everything",
        ],
      }),
    ],
  },
  {
    key: "goals",
    title: "Goals and objectives",
    stage: BUSINESS,
    asks: "What goes wrong today, and what should be better?",
    find: "The one problem worth solving first, and the result you want.",
    canSkip: false,
    items: [
      must(
        "goals.problem",
        "The main problem",
        "What is the main problem you want this to solve?",
        "The first version should fix the thing that matters most.",
        [
          "Too much work is done by hand",
          "Customers can’t find or reach us",
          "Mistakes or lost information",
          "We’re losing sales",
        ],
      ),
      must(
        "goals.result",
        "The wanted result",
        "If it works well, what will be different?",
        "It gives everyone the same picture of success.",
        [
          "More sales or bookings",
          "Less time on routine work",
          "Happier customers",
          "Fewer mistakes",
        ],
      ),
      useful("goals.measure", "How success is measured"),
    ],
  },
  {
    key: "functionality",
    title: "Functionality",
    stage: PRODUCT,
    asks: "What must people be able to do with it?",
    find: "Every action the product has to support, and which ones you need on day one.",
    canSkip: false,
    items: [
      must(
        "functionality.actions",
        "The main actions",
        "What must people be able to do with it?",
        "These become the main features of your product.",
        [
          "Create an account and sign in",
          "Browse or search",
          "Order, book or pay",
          "Send a message or request",
          "Follow the progress of something",
        ],
      ),
      must(
        "functionality.journey",
        "The most important action, step by step",
        "Think of the most important thing people will do. What happens from start to finish?",
        "Walking through it shows the steps that are easy to miss.",
        [
          "They choose, pay and get a confirmation",
          "They send a request and we reply",
          "They book a time and get a reminder",
        ],
      ),
      must(
        "functionality.day_one",
        "Needed on day one",
        "What must the first version have on day one?",
        "It keeps the first version small enough to finish.",
        [
          "Only the most important action",
          "Everything we have talked about",
          "Whatever is quickest to launch",
        ],
      ),
      useful("functionality.problems", "What happens when things go wrong", {
        text: "What could go wrong along the way, and what should happen then?",
        why: "Planning for problems now avoids surprises later.",
        suggestions: [
          "A payment fails",
          "Someone cancels or changes their mind",
          "Something is sold out or fully booked",
          "Someone enters the wrong details",
        ],
      }),
      useful("functionality.later", "What can wait", {
        text: "What can wait until later, or be left out?",
        why: "Agreeing what to leave out is as useful as agreeing what to build.",
        suggestions: ["A mobile app", "Reports", "More languages", "Nothing can wait"],
      }),
    ],
  },
  {
    key: "experience",
    title: "User experience and journey",
    stage: PRODUCT,
    asks: "How will people find it and get started?",
    find: "The path from first visit to getting something done, and whether people need an account.",
    canSkip: true,
    items: [
      must(
        "experience.start",
        "How people arrive and get started",
        "How will people find it and get started?",
        "The first minute decides whether people stay.",
        [
          "From a search or social media",
          "From a link we send them",
          "From our existing website",
          "We’ll show them in person",
        ],
      ),
      must(
        "experience.accounts",
        "Accounts or no accounts",
        "Should people need an account to use it?",
        "Accounts protect private details, but add a step for new people.",
        [
          "Yes, for everything",
          "Only to buy, book or save something",
          "No, anyone can use it",
          "Only our staff need accounts",
        ],
      ),
      useful("experience.devices", "Devices"),
      useful("experience.accessibility", "Accessibility needs"),
    ],
  },
  {
    key: "design",
    title: "Design and branding",
    stage: PRODUCT,
    asks: "How should it look and feel?",
    find: "The branding you already have, and the style you want.",
    canSkip: true,
    items: [
      must(
        "design.brand",
        "Existing brand",
        "Do you already have a logo, colors or other branding?",
        "It tells us whether to follow a style or create one.",
        [
          "Yes, all of it",
          "Only a logo",
          "Yes, but we want to change it",
          "No, we need something new",
        ],
      ),
      must(
        "design.tone",
        "Look and tone",
        "How should it look and feel?",
        "A few words here guide every screen.",
        ["Simple and calm", "Bold and energetic", "Friendly and warm", "Serious and professional"],
      ),
      useful("design.examples", "Examples liked or disliked", {
        text: "Is there a website or app whose look you like, or one you don’t?",
        why: "An example often says more than a description.",
        suggestions: [
          "I like one, and I’ll name it",
          "I dislike one, and I’ll name it",
          "No example comes to mind",
        ],
      }),
    ],
  },
  {
    key: "content",
    title: "Content and information",
    stage: PRODUCT,
    asks: "What will it show or keep?",
    find: "The records, words and pictures involved, and where they come from.",
    canSkip: false,
    items: [
      must(
        "content.what",
        "What it shows or stores",
        "What information will it show or keep?",
        "It tells us what has to be stored, and what someone has to write or supply.",
        [
          "Products and prices",
          "Customer details",
          "Orders or bookings",
          "Articles, photos or videos",
          "Documents",
        ],
      ),
      useful("content.source", "Who supplies it"),
      useful("content.languages", "Languages"),
    ],
  },
  {
    key: "operations",
    title: "Operations and workflows",
    stage: OPERATIONS,
    asks: "What happens behind the scenes?",
    find: "The steps you or your team take when something new comes in.",
    canSkip: true,
    items: [
      must(
        "operations.steps",
        "What staff do",
        "When a new order, booking or request comes in, what do you or your team do?",
        "The product has to fit the way you really work.",
        [
          "Someone checks and approves it",
          "It goes to a certain person",
          "We prepare and deliver it",
          "Nothing, it should be automatic",
        ],
      ),
      useful("operations.approvals", "Approvals"),
      useful("operations.messages", "Messages sent"),
    ],
  },
  {
    key: "payments",
    title: "Payments and other services",
    stage: OPERATIONS,
    asks: "Will people pay, and what must it connect to?",
    find: "How money is taken, if at all, and the tools it has to work with.",
    canSkip: true,
    items: [
      must(
        "payments.taken",
        "Whether money is taken",
        "Will people pay through it?",
        "Payments add rules and costs, so it helps to know early.",
        [
          "Yes, one payment at a time",
          "Yes, a regular subscription",
          "No, they pay another way",
          "No money is involved",
        ],
      ),
      must(
        "payments.services",
        "Tools it must connect to",
        "Which other tools does it need to work with?",
        "Each connection has to be planned and tested.",
        ["Email or text messages", "A calendar", "Accounting software", "Maps or delivery", "None"],
      ),
      useful("payments.refunds", "Refunds"),
      useful("payments.provider", "Provider already used"),
    ],
  },
  {
    key: "administration",
    title: "Administration and management",
    stage: OPERATIONS,
    asks: "Who will look after it?",
    find: "Who runs it day to day, and what they can change without a developer.",
    canSkip: true,
    items: [
      must(
        "administration.who",
        "Who manages it",
        "Who will look after it once it’s running?",
        "It decides how simple the management screens must be.",
        ["Me", "Someone on my team", "Several people with different jobs", "An outside company"],
      ),
      must(
        "administration.changes",
        "What they must change",
        "What should they be able to change without a developer?",
        "Anything not on this list may need a developer later.",
        ["Text and pictures", "Products and prices", "Orders or bookings", "People’s accounts"],
      ),
      useful("administration.reports", "Reports"),
    ],
  },
  {
    key: "security",
    title: "Security and privacy",
    stage: LIMITS_STAGE,
    asks: "What is private, and who may see it?",
    find: "The information that needs protecting, and who should have access.",
    canSkip: false,
    items: [
      must(
        "security.private",
        "Private information held",
        "Will it hold any private information?",
        "Private information needs extra protection.",
        [
          "Names and contact details",
          "Payment details",
          "Health or identity details",
          "Private business information",
          "Nothing private",
        ],
      ),
      must(
        "security.access",
        "Who may see it",
        "Who may see that private information?",
        "It sets the access rules we have to build.",
        [
          "Only the person it belongs to",
          "That person and our staff",
          "Only certain staff",
          "Outside partners too",
        ],
      ),
      useful("security.rules", "Laws or rules"),
    ],
  },
  {
    key: "budget",
    title: "Budget, timeline and expectations",
    stage: LIMITS_STAGE,
    asks: "When do you need it, and what can you spend?",
    find: "The dates and budget that shape a realistic first version.",
    canSkip: false,
    items: [
      must(
        "budget.date",
        "Target date",
        "When do you need the first version?",
        "The date affects how much can go into it.",
        ["As soon as possible", "Within 3 months", "Within 6 months", "There’s no fixed date"],
      ),
      must(
        "budget.range",
        "Budget",
        "Do you have a budget in mind?",
        "It helps us suggest a first version you can afford.",
        [
          "Yes, and I’ll write it below",
          "I have a rough idea",
          "I need an estimate first",
          "I’d rather not say yet",
        ],
      ),
      useful("budget.technology", "Fixed technology"),
      useful("budget.support", "Support after launch"),
    ],
  },
];

export const findCategory = (key: string) =>
  categories.find((category) => category.key === key) ?? null;

export const categoryLimit = (limits: Limits, category: string) =>
  limits.categories[category] ?? limits.category;

export const stages = [...new Set(categories.map(({ stage }) => stage))].map((title) => ({
  title,
  categories: categories.filter(({ stage }) => stage === title),
}));
