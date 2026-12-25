import { describe, expect, it, vi } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { DocumentContent } from "./document";
import { buildBlueprint } from "./blueprint";
import { canMakePdf, makePdf, pdfName } from "./document-pdf";

vi.mock("server-only", () => ({}));

const content = (change: Partial<DocumentContent> = {}): DocumentContent => ({
  format: 1,
  name: "Clinic booking",
  building: "A website",
  company: "Smile & Co",
  role: null,
  idea: "Online booking for my clinic",
  understoodAt: "2026-12-24T00:00:00Z",
  topics: [
    {
      key: "business",
      number: 1,
      title: "Business overview",
      lines: Array.from({ length: 40 }, (_, index) => ({
        id: String(index),
        ref: `1.${index + 1}`,
        about: "What the business does",
        text: `Requirement number ${index + 1} is here.`,
        asked: null,
        own: false,
        quotes: [{ written: true, quote: `Client words ${index + 1}`, answer: 1 }],
      })),
    },
  ],
  open: [{ topic: "Goals", about: "The wanted result", why: "unsure", detail: null, quotes: [] }],
  leftOut: [],
  answers: [{ number: 1, question: "What do you do?", chosen: ["We sell"], text: "Teeth" }],
  ...change,
});

/** Eighty lines of many lengths in many sections, so that titles meet the end of a page. */
function blueprintOf(shift: number) {
  const keys = ["summary", "overview", "background", "audience", "roles", "features", "journeys"];
  const more = ["data", "design", "releases", "acceptance", "security", "rules", "risks"];
  const [topic] = content().topics;
  const base = content({
    format: 3,
    leftOut: [{ title: "Payments", reason: "Nothing is sold.", quotes: [] }],
    open: [
      { topic: "", about: "The colours", why: "unsure", detail: null, quotes: [] },
      { topic: "", about: "Opening hours", why: "unclear", detail: "Weekends?", quotes: [] },
      { topic: "", about: "Backups", why: "waiting", detail: null, quotes: [] },
    ],
    topics: [...keys, ...more].map((key, index) => ({
      ...topic!,
      key,
      title: key,
      lines: Array.from({ length: 1 + ((index + shift) % 5) }, (_, at) => ({
        ...topic!.lines[0]!,
        id: `${key}-${at}`,
        ref: `${index}.${at}`,
        text: `Point ${key}${at} ${"has some more words ".repeat((index * 3 + at + shift) % 17)}end.`,
        ...(at === 1 && { suggested: true as const, quotes: [], about: `Idea ${key}` }),
      })),
    })),
  });
  return { ...base, blueprint: buildBlueprint(base) };
}

/** The text of each page. */
async function read(input: DocumentContent) {
  const file = await makePdf({ content: input, version: 2, approvedAt: "2026-12-25T00:00:00Z" });
  const pdf = await getDocument({ data: new Uint8Array(file), verbosity: 0 }).promise;
  const pages: string[] = [];
  const overlaps: string[] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    const placed = items.flatMap((item) =>
      "str" in item && item.str.trim() && item.height > 2
        ? [{ text: item.str, x: item.transform[4], y: item.transform[5], ...item, str: "" }]
        : [],
    );
    for (const [at, one] of placed.entries())
      for (const two of placed.slice(at + 1)) {
        const apart = Math.abs(one.y - two.y);
        const beside = one.x + one.width <= two.x + 1 || two.x + two.width <= one.x + 1;
        // Text on one line stands beside the other, and lines keep their distance.
        if (!beside && apart < 0.7 * Math.min(one.height, two.height))
          overlaps.push(`page ${number}: "${one.text}" and "${two.text}"`);
      }
    for (const { y, x, width, text } of placed)
      if (y < 20 || x < 40 || x + width > 595 - 40) overlaps.push(`page ${number} edge: ${text}`);
    pages.push(
      items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " "),
    );
  }
  return { pages, overlaps, all: pages.join(" "), outline: await pdf.getOutline() };
}

describe("makePdf", () => {
  it("has every line once, on numbered pages", async () => {
    const { pages, all, outline } = await read(content());
    for (let index = 1; index <= 40; index++)
      expect(all.split(`Requirement number ${index} is here.`)).toHaveLength(2);
    expect(pages[0]).toContain("Clinic booking");
    expect(pages[0]).toContain("25 December 2026");
    expect(pages.length).toBeGreaterThan(3);
    pages.slice(1).forEach((page, index) => {
      expect(page).toContain(`Page ${index + 2} of ${pages.length}`);
      // No page is left almost empty.
      expect(page.length).toBeGreaterThan(80);
    });
    expect(outline.map(({ title }) => title)).toContain("Open questions");
  });

  it("follows the master structure, and marks what we suggested", async () => {
    const [topic] = content().topics;
    const { all, outline } = await read(
      content({
        format: 2,
        history: [{ version: 1, approvedAt: "2026-12-24T00:00:00Z" }],
        omitted: ["38. Risks and considerations"],
        topics: [
          {
            key: "information",
            number: "1",
            title: "Document information",
            part: "Front matter",
            block: "information",
            lines: [],
          },
          {
            key: "contents",
            number: "2",
            title: "Table of contents",
            part: "Front matter",
            block: "contents",
            lines: [],
          },
          { ...topic!, number: "4", part: "Part 1", block: "idea" },
          {
            key: "testing",
            number: "35",
            title: "Testing",
            part: "Part 5",
            lines: [
              {
                ...topic!.lines[0]!,
                id: "s",
                ref: "35.1",
                text: "Two people try it.",
                quotes: [],
                suggested: true,
                means: "You need an afternoon.",
                from: ["4.1"],
              },
            ],
          },
          {
            key: "vision",
            number: "36",
            title: "Dependencies",
            part: "Part 5",
            lines: [],
            undecided: true,
          },
          {
            key: "open",
            number: "37",
            title: "Unresolved questions",
            part: "Part 5",
            block: "open",
            lines: [],
          },
        ],
      }),
    );
    expect(outline.map(({ title }) => title)).toEqual([
      "1. Document information",
      "2. Table of contents",
      "4. Business overview",
      "35. Testing",
      "36. Dependencies",
      "37. Unresolved questions",
    ]);
    for (const words of [
      "Version 1, approved 24 December 2026",
      "Version 2, approved 25 December 2026",
      "left out: 38. Risks and considerations",
      "Online booking for my clinic",
      "Suggested by us, accepted by the client",
      "You need an afternoon.",
      "Follows from 4.1",
      "Still to be decided.",
      "The wanted result",
    ])
      expect(all).toContain(words);
  });

  it.each([0, 1, 2, 3, 4])("prints a blueprint without a flaw (%i)", async (shift) => {
    const input = blueprintOf(shift);
    const { pages, overlaps, all, outline } = await read(input);
    expect(overlaps).toEqual([]);
    expect(outline.map(({ title }) => title)).toEqual([
      "01 The big picture",
      "02 The people using it",
      "03 How the product works",
      "04 What’s in the first version",
      "05 What makes it complete",
      "06 Decisions and open questions",
      "Where this comes from",
    ]);
    for (const page of pages) expect(page.length).toBeGreaterThan(80);
    // Every line, and the page number that the contents promise for each chapter.
    for (const { lines } of input.topics)
      for (const { text } of lines) expect(all).toContain(text.split(" ")[1]);
    for (const { title, number } of input.blueprint.chapters) {
      const contents = pages.find((page) => page.includes("In this blueprint"))!;
      const page = Number(contents.match(new RegExp(`${number} +${title} +(\\d+)`))![1]);
      expect(pages[page - 1]).toContain(`${number} ${title}`);
    }
    expect(all).toContain("Recommended");
    expect(all).toContain("Nothing is sold.");
    expect(all).toContain("Our recommendations that you haven’t decided on");
    expect(all).toMatch(/Behind 1\.\d/);
  });

  it("never leaves a title alone at the bottom of a page", async () => {
    // Topics of different lengths, so that some titles fall near the end of a page.
    const [topic] = content().topics;
    const topics = Array.from({ length: 24 }, (_, index) => ({
      ...topic!,
      key: `t${index}`,
      number: index + 1,
      title: `Topic${index + 1}`,
      lines: topic!.lines
        .slice(0, 1 + (index % 4))
        .map((line) => ({ ...line, id: `${index}-${line.id}`, ref: `ref${index + 1}` })),
    })) as unknown as DocumentContent["topics"];
    const { pages } = await read(content({ topics }));
    for (const { title, number } of topics) {
      // The last page that names it, because the contents list names it first.
      const page = pages.findLast((text) => text.includes(`${title} `))!;
      expect(page.split(`${title} `).at(-1)).toContain(`ref${number} `);
    }
  });

  it("never cuts an answer longer than a page", async () => {
    const words = Array.from({ length: 1_600 }, (_, index) => `w${index}`);
    const { all } = await read(
      content({ answers: [{ number: 1, question: "Q?", chosen: [], text: words.join(" ") }] }),
    );
    const seen = new Set(all.split(" "));
    expect(words.filter((word) => !seen.has(word))).toEqual([]);
  });

  it("adds no hyphen where it breaks a line or a web address", async () => {
    const address = `https://example.com/${"abcdefghij/".repeat(20)}end`;
    const { all } = await read(content({ idea: `See ${address} please` }));
    expect(all.replace(/\s/g, "")).toContain(address);
    expect(all).not.toMatch(/-/);
  });

  it("writes Nigerian languages, currencies and emoji", async () => {
    const idea = "Ẹ káàbọ̀ sí ilé ìwòsàn, ₦5,000 → 😀 ✓ ɗaki Привет";
    expect(canMakePdf(content({ idea }))).toBe(true);
    const { all } = await read(content({ idea }));
    for (const word of ["₦5,000", "ɗaki", "Привет"]) expect(all).toContain(word);
  });

  it("refuses letters it cannot write, instead of leaving boxes", async () => {
    for (const idea of ["حجز المواعيد", "在线预约"]) {
      expect(canMakePdf(content({ idea }))).toBe(false);
      await expect(
        makePdf({ content: content({ idea }), version: 1, approvedAt: "2026-12-25T00:00:00Z" }),
      ).rejects.toThrow();
    }
  });
});

it("names the file safely", () => {
  const name = (value: string) => pdfName({ content: content({ name: value }), version: 3 });
  expect(name('Élan "Smile"/../x')).toBe("elan-smile-x-prd-v3.pdf");
  expect(name("…")).toBe("product-prd-v3.pdf");
  expect(pdfName({ content: blueprintOf(0), version: 1 })).toBe("clinic-booking-blueprint-v1.pdf");
});
