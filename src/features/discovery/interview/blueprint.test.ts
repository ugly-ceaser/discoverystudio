import { describe, expect, it } from "vitest";
import {
  blueprintProblems,
  buildBlueprint,
  headings,
  linesOf,
  openIn,
  plan,
  sourcesOf,
} from "./blueprint";
import type { DocumentContent, DocumentSection } from "./document";
import { master } from "./master";

type Line = DocumentSection["lines"][number];
const line = (id: string, change: Partial<Line> = {}): Line => ({
  id,
  ref: `old-${id}`,
  about: "About",
  text: `Text ${id}`,
  asked: null,
  own: false,
  quotes: [{ written: true, quote: "words", answer: 1 }],
  ...change,
});
const ours = (id: string, change: Partial<Line> = {}) =>
  line(id, { suggested: true, quotes: [], ...change });
const content = (sections: Record<string, Line[]>, change: Partial<DocumentContent> = {}) =>
  ({
    topics: Object.entries(sections).map(([key, lines]) => ({
      key,
      number: "",
      title: key,
      lines,
    })),
    leftOut: [],
    open: [],
    answers: [],
    ...change,
  }) as unknown as DocumentContent;

describe("the plan", () => {
  it("has exactly one place for every section that can hold lines", () => {
    const placed = plan.flatMap(({ groups }) => groups.flatMap(([, sections]) => sections)).sort();
    const all = master
      .filter(({ block }) => !["information", "contents", "answers"].includes(block ?? ""))
      .map(({ key }) => key);
    expect(placed).toEqual([...new Set(all)].sort());
  });
});

describe("buildBlueprint", () => {
  it("numbers only what is there, without gaps", () => {
    const { chapters } = buildBlueprint(
      content({ features: [line("a"), line("b")], rules: [line("c")] }),
    );
    expect(chapters.map(({ number, title }) => `${number} ${title}`)).toEqual([
      "01 The big picture",
      "02 How the product works",
      "03 Decisions and open questions",
    ]);
    expect(chapters[1]!.groups.map(({ title }) => title)).toEqual(["What people can do"]);
    expect(linesOf({ glance: [], chapters }).map(({ ref }) => ref)).toEqual(["2.1", "2.2", "3.1"]);
  });

  it("says a thing once when it was understood twice, resting on both answers", () => {
    const again = { quotes: [{ written: false, quote: "other", answer: 2 }] };
    const blueprint = buildBlueprint(
      content({
        features: [
          line("a", { text: "Patients book." }),
          line("b", { text: "patients book", ...again }),
        ],
        // Following from the line that went leads to the one that stayed.
        testing: [ours("s", { from: ["old-b", "old-a"] })],
      }),
    );
    const [first, second] = linesOf(blueprint);
    expect(linesOf(blueprint)).toHaveLength(2);
    expect(first).toMatchObject({ text: "Patients book." });
    expect(first!.quotes.map(({ answer }) => answer)).toEqual([1, 2]);
    expect(second!.from).toEqual([first!.ref]);
  });

  it("never merges what we recommended into what the client said", () => {
    const same = { text: "Patients book." };
    const blueprint = buildBlueprint(
      content({ features: [line("a", same)], stories: [ours("s", same)] }),
    );
    expect(linesOf(blueprint).map(({ suggested }) => Boolean(suggested))).toEqual([false, true]);
  });

  it("opens with what was approved, and prints the summary only there", () => {
    const blueprint = buildBlueprint(
      content({ summary: [ours("s")], overview: [line("a")], background: [line("b")] }),
    );
    expect(blueprint.glance).toEqual([
      { title: "The product", text: "Text s", line: "s", ours: "accepted" },
      { title: "The problem", text: "Text b", line: "b" },
    ]);
    expect(linesOf(blueprint).map(({ id }) => id)).toEqual(["a", "b"]);
    // With too little to say, there is no opening page, and nothing gets lost.
    const small = buildBlueprint(content({ summary: [ours("s")] }));
    expect(small.glance).toEqual([]);
    expect(linesOf(small).map(({ id }) => id)).toEqual(["s"]);
  });

  it("keeps a section it does not know in sight", () => {
    const { chapters } = buildBlueprint(content({ something_new: [line("a")] }));
    expect(chapters.at(-1)!.groups.at(-1)).toMatchObject({ title: "something_new" });
  });

  it("refuses a requirement without evidence", () => {
    expect(() => buildBlueprint(content({ features: [line("a", { quotes: [] })] }))).toThrow(
      "no evidence",
    );
    expect(() =>
      buildBlueprint(content({ features: [line("a", { quotes: [], own: true })] })),
    ).not.toThrow();
  });
});

describe("blueprintProblems", () => {
  const input = content(
    { overview: [line("a")], background: [line("b")], testing: [ours("s")] },
    { open: [{ topic: "", about: "Colours", why: "unsure", detail: null, quotes: [] }] },
  );
  const broken = (
    change: (lines: Line[], blueprint: ReturnType<typeof buildBlueprint>) => void,
  ) => {
    const blueprint = structuredClone(buildBlueprint(input));
    change(linesOf(blueprint), blueprint);
    return blueprintProblems(input, blueprint).join("; ");
  };
  it("finds nothing wrong with what we build", () => expect(broken(() => {})).toBe(""));
  it.each<[string, Parameters<typeof broken>[0]]>([
    ["never approved", (lines) => (lines[0]!.text = "Made up")],
    ["is missing", (_, { chapters }) => chapters[0]!.groups.pop()],
    ["hides whose it is", (lines) => delete lines.at(-1)!.suggested],
    ["number is used twice", (lines) => (lines[1]!.ref = lines[0]!.ref)],
    ["open points are hidden", (_, { chapters }) => chapters.pop()],
    ["opening page says something else", (_, { glance }) => (glance[0]!.text = "Else")],
  ])("notices when something %s", (problem, change) => expect(broken(change)).toContain(problem));
});

it("lists what is open once, and in full only where there is something to tell", () => {
  const open = [
    { about: "Hours", why: "unclear", detail: "Weekends?" },
    { about: "Colours", why: "unsure", detail: null },
    { about: "Fonts", why: "unsure", detail: null },
    { about: "Pages", why: "not_discussed", detail: null },
  ] as DocumentContent["open"];
  expect(openIn(content({}, { open }))).toEqual([
    { title: "Hours", text: "Weekends?", why: "Still unclear" },
    { title: "You weren’t sure yet", text: "Colours; Fonts." },
    { title: "Not talked about yet", text: "Pages." },
  ]);
});

it("names the points that rest on each answer", () => {
  const input = content(
    { features: [line("a"), ours("s")], rules: [line("b")] },
    { answers: [{ number: 1, question: "Q?", chosen: [], text: "words" }] },
  );
  expect(sourcesOf(input, buildBlueprint(input))).toMatchObject([{ supports: ["2.1", "3.1"] }]);
});

it("says what a line is about only when that changes", () => {
  const about = (...names: string[]) =>
    headings({
      title: "",
      lines: names.map((name, index) => line(String(index), { about: name })),
    });
  expect(about("Rules", "Rules")).toEqual([null, null]);
  expect(about("Rules", "Rules", "Trouble")).toEqual(["Rules", null, "Trouble"]);
});
