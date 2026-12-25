import type { DocumentContent, DocumentSection, OpenReason } from "./document";

/**
 * The Product Blueprint: what a founder reads, approves and buys. Code arranges the
 * approved lines of a document into six chapters. It never writes, changes or drops one.
 * It is saved with the approved document, so later changes here never change an old one.
 */

type Line = DocumentSection["lines"][number];
export type BlueprintGroup = {
  title: string;
  lines: Line[];
  /** What was left out, or what is still open, instead of lines. */
  block?: "idea" | "left_out" | "open";
};
export type BlueprintChapter = {
  key: string;
  number: string;
  title: string;
  groups: BlueprintGroup[];
};
export type Blueprint = {
  /** The product at a glance, for the opening page. */
  glance: { title: string; text: string; line: string; ours?: "accepted" | "changed" }[];
  chapters: BlueprintChapter[];
};

type Plan = {
  key: string;
  title: string;
  /** Titles, with the sections of the master structure that stand below each. */
  groups: [title: string, sections: string[], block?: BlueprintGroup["block"]][];
};
export const plan: Plan[] = [
  {
    key: "picture",
    title: "The big picture",
    groups: [
      ["The product", ["summary", "overview"], "idea"],
      ["The problem it solves", ["background"]],
      ["What it should achieve", ["vision"]],
      ["How you’ll know it works", ["metrics"]],
    ],
  },
  {
    key: "people",
    title: "The people using it",
    groups: [
      ["Who it is for", ["audience"]],
      ["Who does what", ["roles"]],
      ["Signing in and access", ["signin", "workspace"]],
    ],
  },
  {
    key: "works",
    title: "How the product works",
    groups: [
      ["What people can do", ["features", "stories"]],
      ["How it behaves", ["requirements"]],
      ["A visit from start to finish", ["journeys", "flows"]],
      ["Pages and screens", ["structure", "found", "forms"]],
      ["Information it keeps", ["data", "import"]],
      ["Messages", ["notifications"]],
      ["Finding things and reports", ["search"]],
      ["Running it day to day", ["administration"]],
      ["Look and feel", ["design"]],
      ["Words, pictures and languages", ["content"]],
      [
        "Where and how it can be used",
        ["platforms", "accessibility", "stores", "phone", "offline"],
      ],
    ],
  },
  {
    key: "first",
    title: "What’s in the first version",
    groups: [
      ["What it covers", ["scope"]],
      ["Now and later", ["releases"]],
      ["Not included", ["out_of_scope"], "left_out"],
      ["What gets built first", ["priorities"]],
    ],
  },
  {
    key: "complete",
    title: "What makes it complete",
    groups: [
      ["When it is finished", ["acceptance"]],
      ["Trying it out", ["testing"]],
      ["Getting it to people", ["release"]],
      ["Keeping it safe and running", ["security", "performance", "reliability", "backup"]],
    ],
  },
  {
    key: "decisions",
    title: "Decisions and open questions",
    groups: [
      ["Rules you confirmed", ["rules"]],
      ["Other services it relies on", ["integrations"]],
      ["Limits to work within", ["dependencies"]],
      ["Risks to watch", ["risks"]],
      ["Words with a special meaning", ["glossary"]],
      ["Examples to look at", ["references"]],
      ["Still to be decided", ["open"], "open"],
    ],
  },
];

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The same requirement read twice is one requirement, resting on both answers. */
function merged(lines: Line[]) {
  const seen = new Map<string, Line>();
  /** Old references that now lead to the line that was kept. */
  const same = new Map<string, string>();
  for (const line of lines) {
    const key = `${line.suggested ? "ours" : "theirs"} ${line.asked ?? ""} ${plain(line.text) || line.id}`;
    const first = seen.get(key);
    if (!first) {
      seen.set(key, { ...line, quotes: [...line.quotes] });
      continue;
    }
    same.set(line.ref, first.ref);
    for (const quote of line.quotes)
      if (!first.quotes.some((one) => one.quote === quote.quote && one.answer === quote.answer))
        first.quotes.push(quote);
  }
  return { lines: [...seen.values()], same };
}

/** The opening page. It has the first thing that was approved about each. */
function glanceAt(topics: DocumentContent["topics"]): Blueprint["glance"] {
  const first = (title: string, ...sections: string[]) => {
    const line = sections
      .flatMap((section) => topics.find(({ key }) => key === section)?.lines ?? [])
      .find(({ asked }) => !asked);
    if (!line) return [];
    const ours = line.changed ? ("changed" as const) : ("accepted" as const);
    return [{ title, text: line.text, line: line.id, ...(line.suggested && { ours }) }];
  };
  const glance = [
    ...first("The product", "summary", "overview"),
    ...first("The problem", "background"),
    ...first("Who it is for", "audience"),
    ...first("The first version", "releases", "scope"),
  ];
  return glance.length > 1 ? glance : [];
}

export function buildBlueprint(content: Pick<DocumentContent, "topics" | "leftOut" | "open">) {
  const { leftOut, open } = content;
  const glance = glanceAt(content.topics);
  // The summary stands at the front, so it is not printed again on the next page.
  const topics = glance.some(({ ours }) => ours)
    ? content.topics.filter(({ key }) => key !== "summary")
    : content.topics;
  const known = new Set(plan.flatMap(({ groups }) => groups.flatMap(([, sections]) => sections)));
  const other = topics.filter(({ key, lines }) => lines.length > 0 && !known.has(key));
  const filled = { idea: true, left_out: leftOut.length > 0, open: open.length > 0 };

  const chapters = plan
    .map(({ key, title, groups }) => ({
      key,
      title,
      groups: [
        ...groups.map(([title, sections, block]) => ({
          title,
          lines: sections.flatMap(
            (section) => topics.find((topic) => topic.key === section)?.lines ?? [],
          ),
          ...(block && filled[block] && { block }),
        })),
        ...(key === "decisions" ? other.map(({ title, lines }) => ({ title, lines })) : []),
      ].filter((group) => group.lines.length > 0 || "block" in group),
    }))
    .filter(({ groups }) => groups.length > 0);

  // Numbers follow what is there, so no reader looks for something that is missing.
  const all = merged(chapters.flatMap(({ groups }) => groups.flatMap(({ lines }) => lines)));
  const kept = new Map(all.lines.map((line) => [line.id, line]));
  const refs = new Map<string, string>();
  const numbered = chapters
    .map((chapter) => ({
      ...chapter,
      groups: chapter.groups
        .map((group) => ({ ...group, lines: group.lines.flatMap(({ id }) => kept.get(id) ?? []) }))
        .filter((group) => group.lines.length > 0 || "block" in group),
    }))
    .filter(({ groups }) => groups.length > 0)
    .map((chapter, index): BlueprintChapter => {
      let count = 0;
      return {
        ...chapter,
        number: String(index + 1).padStart(2, "0"),
        groups: chapter.groups.map((group) => ({
          ...group,
          lines: group.lines.map((line) => {
            const ref = `${index + 1}.${++count}`;
            refs.set(line.ref, ref);
            return { ...line, ref };
          }),
        })),
      };
    });
  for (const { groups } of numbered)
    for (const { lines } of groups)
      for (const line of lines)
        if (line.from)
          line.from = [
            ...new Set(line.from.flatMap((ref) => refs.get(all.same.get(ref) ?? ref) ?? [])),
          ];

  const blueprint: Blueprint = { glance, chapters: numbered };
  const problems = blueprintProblems(content, blueprint);
  if (problems.length > 0) throw new Error(`The blueprint is not right: ${problems.join("; ")}`);
  return blueprint;
}

export const linesOf = ({ chapters }: Blueprint) =>
  chapters.flatMap(({ groups }) => groups.flatMap(({ lines }) => lines));

/** Everything that must hold before anyone may read, approve or buy it. */
export function blueprintProblems(
  { topics, leftOut, open }: Pick<DocumentContent, "topics" | "leftOut" | "open">,
  blueprint: Blueprint,
) {
  const problems: string[] = [];
  const say = (wrong: boolean, problem: string) => wrong && problems.push(problem);
  const approved = topics.flatMap(({ lines }) => lines);
  const shown = linesOf(blueprint);
  const texts = new Set(
    [...shown, ...blueprint.glance.filter(({ ours }) => ours)].map(({ text }) => plain(text)),
  );
  const byId = new Map(approved.map((line) => [line.id, line]));
  for (const { ref, text } of approved)
    say(!texts.has(plain(text)), `approved line ${ref} is missing`);
  for (const line of shown) {
    const source = byId.get(line.id);
    say(!source || source.text !== line.text, `${line.ref} was never approved`);
    say(Boolean(source?.suggested) !== Boolean(line.suggested), `${line.ref} hides whose it is`);
    say(!line.suggested && !line.own && line.quotes.length === 0, `${line.ref} has no evidence`);
  }
  for (const { line, text, ours } of blueprint.glance) {
    const source = byId.get(line);
    say(source?.text !== text, "the opening page says something else");
    say(Boolean(source?.suggested) !== Boolean(ours), "the opening page hides whose words it has");
  }
  say(new Set(shown.map(({ ref }) => ref)).size !== shown.length, "a number is used twice");
  const groups = blueprint.chapters.flatMap(({ groups }) => groups);
  say(
    groups.some(({ lines, block }) => lines.length === 0 && !block),
    "a part is empty",
  );
  say(open.length > 0 && !groups.some(({ block }) => block === "open"), "open points are hidden");
  say(
    leftOut.length > 0 && !groups.some(({ block }) => block === "left_out"),
    "left out is hidden",
  );
  return problems;
}

const reasons: Record<OpenReason, string> = {
  unclear: "Still unclear",
  unsure: "You weren’t sure yet",
  not_prepared: "Not worked out yet",
  waiting: "Our recommendations that you haven’t decided on",
  not_discussed: "Not talked about yet",
};
/** What still needs an answer. Whatever has only a name shares one entry with others like it. */
export function openIn({ open }: DocumentContent): { title: string; text: string; why?: string }[] {
  const named = (why: OpenReason) => {
    const all = open.filter((one) => one.why === why && !one.detail).map(({ about }) => about);
    return all.length > 0 ? [{ title: reasons[why], text: `${all.join("; ")}.` }] : [];
  };
  return [
    ...open.flatMap(({ about, why, detail }) =>
      detail ? [{ title: about, text: detail, why: reasons[why] }] : [],
    ),
    ...(["unclear", "unsure", "waiting", "not_prepared", "not_discussed"] as const).flatMap(named),
  ];
}

/** How a recommendation is marked. */
export const mark = (changed: boolean) => (changed ? "Recommended, in your words" : "Recommended");

/** The answers that lines rest on, with the numbers of those lines. */
export function sourcesOf({ answers }: DocumentContent, blueprint: Blueprint) {
  const lines = linesOf(blueprint);
  return answers.flatMap((answer) => {
    const supports = lines
      .filter(({ quotes }) => quotes.some((quote) => quote.answer === answer.number))
      .map(({ ref }) => ref);
    return supports.length > 0 ? [{ ...answer, supports }] : [];
  });
}

/** The words above a line: only where a part mixes several things, and once for each. */
export function headings({ lines }: BlueprintGroup) {
  const mixed = new Set(lines.filter((line) => !line.suggested).map(({ about }) => about)).size > 1;
  let last = "";
  return lines.map(({ suggested, about }) => {
    if (suggested) return about;
    const heading = mixed && about !== last ? about : null;
    last = about;
    return heading;
  });
}
