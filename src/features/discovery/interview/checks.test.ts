import { describe, expect, it } from "vitest";
import { basisIn, draftProblems, findQuote, learn, toQuestion, type Said } from "./checks";
import type { Interview } from "./engine";
import type { Draft, Reading } from "./prompts";

describe("quotes", () => {
  const text = "We’re a clinic in  Lagos.\nPatients call us — all day!";
  it("finds the client's exact words, whatever the spacing and quote style", () => {
    expect(findQuote(text, "we're a clinic in Lagos")).toBe("We’re a clinic in  Lagos");
    expect(findQuote(text, "Patients call us - all day!")).toBe("Patients call us — all day!");
  });
  it("refuses words the client did not write, parts of words and empty quotes", () => {
    expect(findQuote(text, "We're a hospital in Lagos")).toBeNull();
    expect(findQuote(text, "clinic Lagos")).toBeNull();
    expect(findQuote(text, "lini")).toBeNull();
    expect(findQuote(text, ".")).toBeNull();
    expect(findQuote(text, "")).toBeNull();
    expect(findQuote("Costs (a+b)* more", "(a+b)*")).toBe("(a+b)*");
  });
});

/** What sessions of version 3 began with, and keep. */
const LIMITS = { total: 40, category: 5, categories: { functionality: 8 }, clarifications: 2 };
const INTERVIEW_VERSION = 3;

const interview = (change: Partial<Interview> = {}): Interview => ({
  version: INTERVIEW_VERSION,
  type: "web_app",
  limits: LIMITS,
  asked: [
    { category: "business", item: "business.what" },
    { category: "business", item: "business.why_now" },
  ],
  items: { "business.what": "covered", "business.why_now": "answered" },
  skippedCategories: [],
  notApplicable: [],
  ...change,
});
const said = new Map<number, Said>([
  [1, { id: "r1", text: "We never take payments", chosen: ["We provide a service"] }],
  [2, { id: "r2", text: "Patients pay online by card", chosen: ["We’re growing"] }],
]);
const read = (reading: Partial<Reading>, change: Partial<Interview> = {}, kind = "answered") =>
  learn(
    { not_understood: false, findings: [], items: [], skips: [], next_question: null, ...reading },
    {
      interview: interview(change),
      said,
      current: { sequence: 2, item: "business.why_now", kind: kind as "answered" },
      neverSkip: [],
    },
  );
const finding = (
  item: string,
  kind: "requirement" | "unclear" | "conflict",
  ...evidence: [number, string][]
) => ({
  item,
  kind,
  statement: "Patients pay online",
  evidence: evidence.map(([from, quote]) => ({ from, quote })),
});

describe("what we accept from AI", () => {
  it("keeps a reading as an interpretation, with the client's words", () => {
    const { learned } = read({
      findings: [finding("payments.taken", "requirement", [2, "pay online"], [2, "we’re GROWING"])],
    });
    expect(learned.findings).toEqual([
      {
        item: "payments.taken",
        classification: "INFERRED",
        statement: "Patients pay online",
        evidence: [
          { response: "r2", kind: "written", quote: "pay online" },
          { response: "r2", kind: "chosen", quote: "We’re growing" },
        ],
      },
    ]);
  });

  it("drops invented quotes, unknown questions and findings without the newest answer", () => {
    const { learned, items } = read({
      findings: [
        finding("payments.taken", "requirement", [2, "pay with cash"]),
        finding("payments.taken", "requirement", [9, "pay online"]),
        finding("payments.taken", "requirement", [1, "We never take payments"]),
      ],
      items: [{ item: "payments.taken", state: "covered" }],
    });
    expect(learned.findings).toEqual([]);
    expect(items).toEqual({});
  });

  it("calls an item covered only with proof", () => {
    const items = [{ item: "business.why_now", state: "covered" as const }];
    expect(read({ items }).items).toEqual({});
    expect(
      read({ items, findings: [finding("business.why_now", "requirement", [2, "pay online"])] })
        .items,
    ).toEqual({ "business.why_now": "covered" });
  });

  it("never turns unsure or not applicable into something else", () => {
    const reading = {
      findings: [
        finding("business.why_now", "requirement", [2, "pay online"]),
        finding("payments.taken", "requirement", [2, "pay online"]),
      ],
      items: [
        { item: "business.why_now", state: "covered" as const },
        { item: "payments.taken", state: "covered" as const },
      ],
    };
    const change = { items: { "payments.taken": "not_applicable" as const } };
    expect(read(reading, change, "unsure").items).toEqual({});
    expect(read(reading, change, "not_applicable").items).toEqual({});
  });

  it("flags a contradiction only with both sides", () => {
    const items = [{ item: "payments.taken", state: "conflict" as const }];
    expect(
      read({ items, findings: [finding("payments.taken", "conflict", [2, "pay online"])] }).items,
    ).toEqual({});
    const both = read({
      items,
      findings: [
        finding("payments.taken", "conflict", [2, "pay online"], [1, "never take payments"]),
      ],
    });
    expect(both.items).toEqual({ "payments.taken": "conflict" });
    expect(both.learned.findings[0]!.classification).toBe("UNRESOLVED");
    expect(both.learned.findings[0]!.evidence.map(({ response }) => response)).toEqual([
      "r2",
      "r1",
    ]);
  });

  it("lets AI leave out a topic only with the client's words, and only some topics", () => {
    const skip = (category: string, quote = "pay online") =>
      read({ skips: [{ category, reason: "Not needed", quote }] }).learned.skips;
    expect(skip("design")).toHaveLength(1);
    expect(skip("design", "no design")).toEqual([]);
    expect(skip("design", "never take payments")).toEqual([]); // From an older answer.
    expect(skip("security")).toEqual([]);
    expect(skip("weather")).toEqual([]);
    const asked = [{ category: "design", item: "design.brand" }];
    const skips = [{ category: "design", reason: "Not needed", quote: "pay online" }];
    expect(read({ skips }, { asked }).learned.skips).toEqual([]);
    expect(read({ skips }, { skippedCategories: ["design"] }).learned.skips).toEqual([]);
  });
});

const target = { category: "audience", item: "audience.who", clarification: false };
const draft = (change: Partial<Draft> = {}): Draft => ({
  item: "audience.who",
  based_on: { from: 0, quote: "booking for patients" },
  question: "Which patients will book online?",
  meaning: "We mean the people who will use it most.",
  why: "It helps us plan the first screen.",
  multiple: true,
  options: [
    { label: "New patients", explanation: "People who have never visited you." },
    { label: "Regular patients", explanation: "People you already know." },
  ],
  ...change,
});
const option = (label: string, explanation = "What it means.") => ({ label, explanation });

describe("drafted questions", () => {
  const problems = (change: Partial<Draft>, earlier: string[] = []) =>
    draftProblems(draft(change), target, earlier, client);
  const about = { name: "ClinicFlow", company: "", idea: "Online booking for patients" };
  const client = { about, said };

  it("accepts a good one, with its explanations", () => {
    expect(problems({})).toEqual([]);
    expect(toQuestion(draft())).toMatchObject({
      why: "We mean the people who will use it most. It helps us plan the first screen.",
      details: ["People who have never visited you.", "People you already know."],
    });
  });
  it.each([
    ["wrong_item", { item: "goals.problem" }],
    ["not_one_question", { question: "Who will use it? And why?" }],
    ["not_one_question", { question: "" }],
    ["no_explanation", { meaning: " " }],
    ["no_explanation", { why: "" }],
    ["bad_options", { options: [option("Only one")] }],
    ["bad_options", { options: ["a", "b", "c", "d", "e", "f"].map((label) => option(label)) }],
    ["bad_options", { options: [option("Patients"), option("patients!")] }],
    ["bad_options", { options: [option("Patients"), option("Staff", "")] }],
    ["bad_options", { options: [option("Patients"), option("x".repeat(81))] }],
    ["unsafe_text", { why: "See https://example.com" }],
  ] as [string, Partial<Draft>][])("refuses %s", (problem, change) => {
    expect(problems(change)).toContain(problem);
  });
  it.each([
    ["not_grounded", { based_on: { from: 0, quote: "loyalty points" } }],
    ["not_grounded", { based_on: { from: 7, quote: "Patients pay online" } }],
    ["not_grounded", { based_on: { from: 0, quote: "" } }],
    ["stiff_wording", { question: "What are the primary functionalities required?" }],
    ["stiff_wording", { question: "Could you kindly tell us who will use it?" }],
    ["jargon", { question: "Which user flows matter to you?" }],
    ["jargon", { options: [option("Use an API"), option("By phone")] }],
  ] as [string, Partial<Draft>][])("refuses %s", (problem, change) => {
    expect(problems(change)).toContain(problem);
  });
  it("lets a question use a term that the client used first", () => {
    const theirs = { ...client, about: { ...about, idea: "An API for patients" } };
    const change = { question: "Who calls the API?", based_on: { from: 0, quote: "An API" } };
    expect(draftProblems(draft(change), target, [], theirs)).toEqual([]);
  });
  it("ties a follow-up to something the client answered, not to the description", () => {
    const again = { ...target, clarification: true };
    const asked = (from: number, quote: string) =>
      draftProblems(draft({ based_on: { from, quote } }), again, [], {
        ...client,
        state: "partly",
      });
    expect(asked(0, "booking for patients")).toEqual(["not_grounded"]);
    expect(asked(2, "pay online")).toEqual([]);
  });
  it("does not begin two questions in a row the same way", () => {
    const last = "Which patients will need help?";
    expect(draftProblems(draft(), target, [], { ...client, last })).toEqual(["same_opening"]);
  });
  it("knows the client's words by where they stand", () => {
    const basis = (from: number, quote: string) => basisIn({ from, quote }, about, said);
    expect(basis(0, "clinicflow")).toEqual({ kind: "name", quote: "ClinicFlow" });
    expect(basis(0, "online booking")).toEqual({ kind: "idea", quote: "Online booking" });
    expect(basis(1, "We provide a service")).toMatchObject({ kind: "chosen", response: "r1" });
    expect(basis(1, "online booking")).toBeNull();
  });
  it("refuses the same wording again", () => {
    expect(problems({}, ["Which patients will  book online"])).toEqual(["repeated_wording"]);
  });
  it("leaves out options the page always offers", () => {
    const options = [...draft().options, option("Something else"), option("I’m not sure yet")];
    expect(toQuestion(draft({ options })).suggestions).toEqual([
      "New patients",
      "Regular patients",
    ]);
  });
});
