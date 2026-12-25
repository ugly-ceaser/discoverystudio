import type { ProjectType } from "@/features/projects/schema";

/**
 * The one structure behind every PRD, as approved on 2026-12-24. Sections 1 to 40 and
 * the appendices are common to all products. Those numbered 31A and on are for one kind
 * of product. A section that has nothing to say is left out, and keeps its number free.
 */

/** Groups of suggestions, in the order and the words a client meets them. */
export const suggestionParts = [
  {
    key: "what",
    title: "What people will be able to do",
    text: "Your product in more detail, worked out from what you told us.",
  },
  {
    key: "how",
    title: "How it is arranged",
    text: "The screens, signing in, and the devices it works on.",
  },
  {
    key: "safe",
    title: "Keeping it safe and running",
    text: "What protects people’s information, and what happens when something breaks.",
  },
  {
    key: "build",
    title: "Building and checking it",
    text: "How everyone will know that it is right, and what to do first.",
  },
] as const;
export type PartKey = (typeof suggestionParts)[number]["key"];

export type Section = {
  key: string;
  number: string;
  title: string;
  part: string;
  /** What the client told us about these things stands here. */
  items: string[];
  /** Something the app itself puts here. */
  block?: "information" | "contents" | "idea" | "left_out" | "open" | "answers";
  /** What AI may suggest here, and how many at most. */
  suggest?: { part: PartKey; max: number; guide: string };
  types?: ProjectType[];
};

const FRONT = "Front matter";
const DEFINITION = "Part 1. Product definition";
const SCOPE = "Part 2. Scope and product experience";
const FUNCTIONS = "Part 3. Functional requirements";
const QUALITY = "Part 4. Quality and technical requirements";
const DELIVERY = "Part 5. Delivery and validation";
const APPENDICES = "Appendices";

const section = (
  part: string,
  number: string,
  key: string,
  title: string,
  items: string[] = [],
  more: Pick<Section, "block" | "suggest" | "types"> = {},
): Section => ({ part, number, key, title, items, ...more });
const suggest = (part: PartKey, max: number, guide: string) => ({ suggest: { part, max, guide } });

export const master: Section[] = [
  section(FRONT, "1", "information", "Document information and version history", [], {
    block: "information",
  }),
  section(FRONT, "2", "contents", "Table of contents", [], { block: "contents" }),
  section(
    FRONT,
    "3",
    "summary",
    "Executive summary",
    [],
    suggest(
      "what",
      1,
      "The whole product in 3 to 5 sentences: what it is, for whom, the problem it solves, what the first version does and the result wanted.",
    ),
  ),

  section(
    DEFINITION,
    "4",
    "overview",
    "Product overview",
    ["business.what", "definition.overview"],
    { block: "idea" },
  ),
  section(DEFINITION, "5", "background", "Background and problem statement", [
    "business.why_now",
    "business.today",
    "goals.problem",
    "definition.problem",
  ]),
  section(DEFINITION, "6", "vision", "Product vision and objectives", [
    "goals.result",
    "definition.vision",
  ]),
  section(DEFINITION, "7", "metrics", "Business goals and success metrics", [
    "goals.measure",
    "definition.metrics",
  ]),
  section(DEFINITION, "8", "audience", "Target audience and user personas", [
    "audience.who",
    "audience.needs",
    "definition.audience",
  ]),
  section(DEFINITION, "9", "roles", "Stakeholders and user roles", [
    "business.people",
    "administration.who",
    "audience.access",
    "definition.roles",
  ]),

  section(
    SCOPE,
    "10",
    "scope",
    "Product scope",
    ["scope.product"],
    suggest("what", 1, "In 2 or 3 sentences, what the product covers and where it stops."),
  ),
  section(SCOPE, "11", "releases", "MVP scope and future releases", [
    "functionality.day_one",
    "functionality.later",
    "scope.releases",
  ]),
  section(SCOPE, "12", "out_of_scope", "Out-of-scope requirements", ["scope.excluded"], {
    block: "left_out",
  }),
  section(SCOPE, "13", "journeys", "User journeys and use cases", [
    "experience.start",
    "functionality.journey",
    "scope.journeys",
  ]),
  section(
    SCOPE,
    "14",
    "flows",
    "User flows and navigation",
    ["scope.flows"],
    suggest(
      "how",
      1,
      "The path through the screens for the most important action, and how people move between the main parts.",
    ),
  ),
  section(
    SCOPE,
    "15",
    "structure",
    "Information architecture",
    ["content.pages", "scope.structure"],
    suggest("how", 1, "The main screens or pages, and what stands on each."),
  ),
  section(SCOPE, "16", "design", "Design and brand direction", [
    "design.brand",
    "design.tone",
    "scope.design",
  ]),
  section(SCOPE, "17", "content", "Content requirements", [
    "content.source",
    "content.languages",
    "scope.content",
  ]),

  section(FUNCTIONS, "18", "features", "Product features and modules", [
    "functionality.actions",
    "functions.features",
  ]),
  section(
    FUNCTIONS,
    "19",
    "requirements",
    "Detailed functional requirements",
    ["functions.behaviour", "functions.responses"],
    suggest(
      "what",
      5,
      "One precise thing the product must do for each, with what goes in, what happens and what the person sees. Cover the most important actions first.",
    ),
  ),
  section(
    FUNCTIONS,
    "20",
    "stories",
    "User stories",
    [],
    suggest(
      "what",
      3,
      'Each statement has the form "As a [kind of person], I want to [do something], so that [reason]."',
    ),
  ),
  section(FUNCTIONS, "21", "rules", "Business rules and workflows", [
    "operations.steps",
    "operations.approvals",
    "functionality.problems",
    "functions.rules",
    "functions.exceptions",
  ]),
  section(FUNCTIONS, "22", "data", "Data and information requirements", [
    "content.what",
    "functions.data",
  ]),
  section(FUNCTIONS, "23", "notifications", "Notifications and communications", [
    "operations.messages",
    "functions.connections",
  ]),
  section(
    FUNCTIONS,
    "24",
    "search",
    "Search, filtering and reporting",
    ["administration.reports"],
    suggest("what", 1, "How people find something when there is a lot of it."),
  ),
  section(FUNCTIONS, "25", "administration", "Administration and management", [
    "administration.changes",
  ]),
  section(FUNCTIONS, "26", "integrations", "Third-party integrations and external services", [
    "payments.taken",
    "payments.services",
    "payments.refunds",
    "payments.provider",
  ]),

  section(
    QUALITY,
    "27",
    "signin",
    "Authentication and authorisation",
    ["experience.accounts", "security.access"],
    suggest(
      "how",
      1,
      "How people prove who they are, and who may do what. This is the only place for that. Leave it out when nobody signs in.",
    ),
  ),
  section(
    QUALITY,
    "28",
    "security",
    "Security and privacy",
    ["security.private", "security.rules"],
    suggest(
      "safe",
      2,
      "How the private information is protected, and what people are told or asked about it. Say nothing here about who may see what.",
    ),
  ),
  section(
    QUALITY,
    "29",
    "performance",
    "Performance and scalability",
    ["audience.numbers"],
    suggest(
      "safe",
      1,
      "What it must cope with at the busiest moments the client described. Leave it out when they described none.",
    ),
  ),
  section(
    QUALITY,
    "30",
    "accessibility",
    "Accessibility and usability",
    ["experience.accessibility"],
    suggest(
      "how",
      1,
      "What makes it usable for people who see, hear or move differently, or who are new to it.",
    ),
  ),
  section(
    QUALITY,
    "31",
    "platforms",
    "Compatibility and platform requirements",
    ["experience.devices", "experience.phones", "scope.devices"],
    suggest(
      "how",
      1,
      "Which devices, phones or browsers it must work on, with the oldest versions, such as the last two.",
    ),
  ),
  section(QUALITY, "31A", "stores", "Mobile app: installing and updating", [], {
    types: ["mobile_app"],
    ...suggest("how", 1, "How people get the app and its updates, such as through the app stores."),
  }),
  section(
    QUALITY,
    "31B",
    "phone",
    "Mobile app: phone features and permissions",
    ["functionality.phone"],
    {
      types: ["mobile_app"],
      ...suggest(
        "how",
        1,
        "What the app asks permission for, when it asks, and what happens after a no. Only for features the client wants.",
      ),
    },
  ),
  section(QUALITY, "31C", "offline", "Mobile app: use without internet", ["experience.offline"], {
    types: ["mobile_app"],
    ...suggest("how", 1, "What the app does when the connection is weak or gone."),
  }),
  section(QUALITY, "31A", "workspace", "Web app: accounts and working together", [], {
    types: ["web_app"],
    ...suggest(
      "how",
      1,
      "How people join and leave, and what happens when two people work on the same thing.",
    ),
  }),
  section(QUALITY, "31B", "import", "Web app: bringing over information", ["operations.import"], {
    types: ["web_app"],
    ...suggest(
      "how",
      1,
      "How existing information is moved and checked. Only when the client has some to move.",
    ),
  }),
  section(QUALITY, "31A", "found", "Website: being found online", ["experience.found"], {
    types: ["website"],
    ...suggest("how", 1, "What helps search engines and shared links show the pages well."),
  }),
  section(QUALITY, "31B", "forms", "Website: contact and forms", [], {
    types: ["website"],
    ...suggest(
      "how",
      1,
      "How visitors get in touch and how unwanted messages are kept out. Only when visitors can send something.",
    ),
  }),
  section(
    QUALITY,
    "32",
    "reliability",
    "Availability, reliability and error handling",
    ["security.outage"],
    suggest(
      "safe",
      1,
      "What people see when something fails, that nothing they entered is lost, and who is told.",
    ),
  ),
  section(
    QUALITY,
    "33",
    "backup",
    "Backup, recovery and data retention",
    [],
    suggest(
      "safe",
      1,
      "What must never be lost, and what must be possible again after a problem. Give no periods of your own.",
    ),
  ),

  section(
    DELIVERY,
    "34",
    "acceptance",
    "Acceptance criteria",
    ["done.outcomes", "done.acceptance", "done.completion"],
    suggest(
      "build",
      4,
      "Checks the client can do without technical knowledge. Say what they do and what they must then see.",
    ),
  ),
  section(
    DELIVERY,
    "35",
    "testing",
    "Testing and quality assurance requirements",
    [],
    suggest("build", 1, "What has to be tried out before launch, by whom and on what."),
  ),
  section(DELIVERY, "36", "dependencies", "Dependencies and constraints", [
    "budget.range",
    "budget.technology",
    "budget.depends",
    "scope.limits",
  ]),
  section(DELIVERY, "37", "open", "Assumptions and unresolved questions", [], { block: "open" }),
  section(
    DELIVERY,
    "38",
    "risks",
    "Risks and considerations",
    [],
    suggest("build", 2, "What could go wrong for this project, and what is done about it."),
  ),
  section(
    DELIVERY,
    "39",
    "priorities",
    "Implementation priorities",
    [],
    suggest(
      "build",
      1,
      "What is built first, second and third, and why. Follow what the client needs on day one.",
    ),
  ),
  section(
    DELIVERY,
    "40",
    "release",
    "Release considerations and milestones",
    ["budget.date", "budget.support"],
    suggest(
      "build",
      1,
      "The steps from first try-out to launch, in order. Give no dates of your own.",
    ),
  ),

  section(
    APPENDICES,
    "A",
    "glossary",
    "Glossary and terminology",
    [],
    suggest(
      "build",
      3,
      "Words from this project that people could understand differently. The title is the word, the statement its meaning.",
    ),
  ),
  section(APPENDICES, "B", "references", "Supporting references and assets", ["design.examples"]),
  section(APPENDICES, "C", "answers", "Requirements traceability", [], { block: "answers" }),
];

/** The sections for one kind of product. Without a decision yet, only the common ones. */
export const sectionsFor = (type: string | null) =>
  master.filter(({ types }) => !types || types.some((one) => one === type));

/** Where something the client told us stands. A platform section that does not fit gives way to 31. */
export const sectionOf = (item: string, type: string | null) =>
  sectionsFor(type).find(({ items }) => items.includes(item)) ??
  master.find(({ key }) => key === "platforms")!;

export const label = ({ number, title }: Pick<Section, "number" | "title">) =>
  `${number}. ${title}`;
