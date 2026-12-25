import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AiRequest, AiResult } from "@/server/ai/ask";
import { categoriesFor } from "./categories";
import type { Interview, ItemState } from "./engine";
import type { Draft } from "./prompts";
import type { InterviewQuestion, LoadedInterview } from "./queries";
import { completeTurn, learnFromEdit, startInterview } from "./turn";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ ask: vi.fn(), refuse: vi.fn(), rpc: vi.fn(), calls: 0 }));
vi.mock("@/server/ai/ask", () => ({ askAi: mocks.ask }));
vi.mock("@/server/ai/ledger", () => ({ ledger: { refuse: mocks.refuse } }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    // What is recorded about a turn is tested in trace.test.ts.
    rpc: (name: string, input: unknown) =>
      name === "record_ai_trace" ? { error: null } : mocks.rpc(name, input),
    from: (table: string) => {
      const result =
        table === "projects"
          ? {
              data: {
                name: "ClinicFlow",
                company: null,
                type: "website",
                discovery_starts: { idea: "Clinic booking" },
              },
              error: null,
            }
          : { data: [], count: mocks.calls, error: null };
      const query: Record<string, unknown> = {
        then: (done: (value: unknown) => unknown) => Promise.resolve(result).then(done),
      };
      for (const step of ["select", "eq", "order", "single"]) query[step] = () => query;
      return query;
    },
  }),
}));

/** What sessions of version 3 began with, and keep. */
const LIMITS = { total: 40, category: 5, categories: { functionality: 8 }, clarifications: 2 };
const INTERVIEW_VERSION = 3;
const categories = categoriesFor(3);

type Ask = AiRequest<never>;
type Input = { new: { question: string }[] };
type Script = Record<string, (request: Ask, input: Input) => unknown>;
/** Fake AI: a reply for each kind of call. Returning a string means that failure. */
function script(replies: Script) {
  mocks.ask.mockImplementation(async (request: Ask): Promise<AiResult<unknown>> => {
    const reply = replies[request.purpose]?.(request, JSON.parse(request.input));
    if (reply === undefined) throw new Error(`Unexpected call: ${request.purpose}`);
    return typeof reply === "string"
      ? { ok: false, reason: reply as "timeout", attempts: request.maxAttempts ?? 2 }
      : { ok: true, data: reply, call: request.purpose, attempts: 1 };
  });
}
const purposes = () => mocks.ask.mock.calls.map(([{ purpose }]) => purpose);

const draft = (item: string, question = `What about ${item}?`, from = 0): Draft => ({
  item: item as Draft["item"],
  based_on: { from, quote: "clinic" },
  question,
  meaning: "What it means.",
  why: "Why it helps.",
  multiple: false,
  options: ["Yes", "No"].map((label) => ({ label, explanation: `${label} it is.` })),
});
const fine = { same_as: 0, already_answered: false, fits: true, assumes: false, useful: true };
const allFine = (_: Ask, input: Input) => ({
  questions: input.new.map(() => fine),
});
const covered = (item = "business.what") => ({
  findings: [
    { item, kind: "requirement", statement: "A clinic", evidence: [{ from: 1, quote: "clinic" }] },
  ],
  items: [{ item, state: "covered" }],
  skips: [],
  not_understood: false,
});

/** One answered question, unless told otherwise. */
function loaded(
  change: { kind?: "answered" | "skipped" | "unsure"; text?: string; asked?: string[] } = {},
  rules: Partial<Interview> = {},
): LoadedInterview {
  const asked = change.asked ?? ["business.what"];
  const questions = asked.map((item, index): InterviewQuestion => ({
    id: `q${index + 1}`,
    sequence: index + 1,
    category: item.split(".")[0]!,
    item,
    text: `Earlier question ${index + 1}?`,
    why: "",
    suggestions: [],
    details: [],
    multiple: true,
    source: "ai",
    status: change.kind ?? "answered",
    revised: false,
    seconds: 0,
    response: {
      id: `r${index + 1}`,
      kind: change.kind ?? "answered",
      text: change.text ?? "We run a clinic",
      chosen: [],
    },
  }));
  return {
    state: "thinking",
    version: 5,
    checked: false,
    questions,
    open: null,
    skips: [],
    rules: {
      version: INTERVIEW_VERSION,
      type: "web_app",
      limits: LIMITS,
      asked: questions.map(({ category, item }) => ({ category, item })),
      items: {},
      skippedCategories: [],
      notApplicable: [],
      ...rules,
    },
  };
}
type Settled = {
  p_items: Record<string, ItemState>;
  p_learned: { findings: unknown[]; skips: { category: string }[] };
  p_next?: { item: string; source: string; text: string; why: string };
};
const settled = (call = -1) => mocks.rpc.mock.calls.at(call)![1] as Settled;
const prepared = (item: string) =>
  categories.flatMap(({ items }) => items).find(({ key }) => key === item)!.question!.text;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.calls = 0;
  mocks.rpc.mockResolvedValue({ data: "ok", error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("a turn", () => {
  it("saves what AI understood and asks the question it drafted", async () => {
    script({
      read_answer: () => ({ ...covered(), next_question: draft("business.why_now") }),
      check_question: allFine,
    });
    await completeTurn("p", "u", loaded());
    expect(purposes()).toEqual(["read_answer", "check_question"]);
    expect(settled()).toMatchObject({
      p_version: 5,
      p_response: "r1",
      p_items: { "business.what": "covered" },
      p_learned: { findings: [{ classification: "INFERRED" }] },
      p_next: { item: "business.why_now", source: "ai", why: "What it means. Why it helps." },
    });
  });

  it("asks a follow-up only when something is missing", async () => {
    script({
      read_answer: () => ({
        ...covered(),
        items: [{ item: "business.what", state: "partly" }],
        next_question: draft("business.what", "Which care do you give?", 1),
      }),
      check_question: allFine,
    });
    await completeTurn("p", "u", loaded());
    expect(settled().p_next).toMatchObject({ item: "business.what", source: "ai" });
  });

  it("refuses a repeated meaning, tries once more, then asks a prepared question", async () => {
    script({
      read_answer: () => ({ ...covered(), next_question: draft("business.why_now") }),
      draft_question: (_, input) => {
        expect(input).toMatchObject({ refused: { reasons: ["repeated_meaning"] } });
        return { next_question: draft("business.why_now", "Again, why now?") };
      },
      check_question: (_, input) => ({
        questions: input.new.map(({ question }) =>
          question === prepared("business.why_now") ? fine : { ...fine, same_as: 1 },
        ),
      }),
    });
    await completeTurn("p", "u", loaded());
    expect(purposes().filter((p) => p !== "check_question")).toEqual([
      "read_answer",
      "draft_question",
    ]);
    expect(mocks.refuse).toHaveBeenCalledTimes(2);
    expect(settled().p_next).toMatchObject({
      source: "prepared",
      text: prepared("business.why_now"),
    });
    expect(settled().p_items["business.what"]).toBe("covered");
  });

  it("records a follow-up as unresolved instead of repeating the prepared question", async () => {
    script({
      read_answer: () => ({
        ...covered(),
        items: [{ item: "business.what", state: "unclear" }],
        next_question: draft("business.what", "Two? Questions?"),
      }),
      draft_question: () => "invalid",
      check_question: allFine,
    });
    await completeTurn("p", "u", loaded());
    expect(settled().p_items).toEqual({ "business.what": "unresolved" });
    expect(settled().p_next).toMatchObject({ item: "business.why_now", source: "prepared" });
  });

  it("leaves out a prepared question that would repeat something too", async () => {
    script({
      read_answer: () => ({ ...covered(), next_question: null }),
      draft_question: () => "invalid",
      check_question: (_, input) => ({
        questions: input.new.map((__, index) => ({ ...fine, already_answered: index === 0 })),
      }),
    });
    await completeTurn("p", "u", loaded());
    expect(settled().p_items["business.why_now"]).toBe("unresolved");
    expect(settled().p_next!.item).toBe("business.people");
  });

  it.each(["timeout", "rejected", "off", "budget"])(
    "carries on without AI after %s, and calls it no more",
    async (reason) => {
      script({ read_answer: () => reason });
      await completeTurn("p", "u", loaded());
      expect(purposes()).toEqual(["read_answer"]);
      expect(settled().p_items).toEqual({ "business.what": "answered" });
      expect(settled().p_next).toMatchObject({ item: "business.why_now", source: "prepared" });
    },
  );

  it("does not show a draft that nobody could check", async () => {
    script({
      read_answer: () => ({ ...covered(), next_question: draft("business.why_now") }),
      check_question: () => "timeout",
    });
    await completeTurn("p", "u", loaded());
    expect(mocks.refuse).toHaveBeenCalledExactlyOnceWith("read_answer", ["unchecked"]);
    expect(settled().p_next!.source).toBe("prepared");
  });

  it("does not start over when an earlier attempt used its tries", async () => {
    mocks.calls = 2;
    await completeTurn("p", "u", loaded());
    expect(mocks.ask).not.toHaveBeenCalled();
    expect(settled().p_next!.source).toBe("prepared");
  });

  it("does not read a skip, and keeps unsure as unsure", async () => {
    script({
      draft_question: () => ({ next_question: draft("business.why_now") }),
      check_question: allFine,
    });
    await completeTurn("p", "u", loaded({ kind: "skipped", text: "" }));
    expect(purposes()).toEqual(["draft_question", "check_question"]);
    expect(settled().p_items).toEqual({ "business.what": "skipped" });

    script({
      read_answer: () => ({ ...covered(), next_question: draft("business.why_now") }),
      check_question: allFine,
    });
    await completeTurn("p", "u", loaded({ kind: "unsure", text: "Perhaps a clinic" }));
    expect(settled().p_items).toEqual({ "business.what": "unsure" });
  });

  it("leaves out a topic only after a second look at the evidence", async () => {
    const skips = [{ category: "design", reason: "Only staff see it", quote: "clinic" }];
    const read_answer = () => ({ ...covered(), skips, next_question: draft("business.why_now") });
    script({ read_answer, check_question: allFine, check_skip: () => ({ supported: [true] }) });
    await completeTurn("p", "u", loaded());
    expect(settled().p_learned.skips).toMatchObject([{ category: "design" }]);

    script({ read_answer, check_question: allFine, check_skip: () => ({ supported: [false] }) });
    await completeTurn("p", "u", loaded());
    expect(settled().p_learned.skips).toEqual([]);
  });

  it("still opens the next question when the database refuses what AI found", async () => {
    script({
      read_answer: () => ({ ...covered(), next_question: draft("business.why_now") }),
      check_question: allFine,
    });
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: "refused" } });
    await completeTurn("p", "u", loaded());
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    expect(settled()).toMatchObject({
      p_items: { "business.what": "answered" },
      p_learned: { findings: [], skips: [] },
      p_next: { source: "prepared" },
    });
  });

  it("ends when nothing is left to ask", async () => {
    const all = categories.flatMap(({ items }) => items.map(({ key }) => key));
    const items = Object.fromEntries(all.map((key) => [key, "covered" as const]));
    script({ read_answer: () => ({ ...covered(), next_question: null }) });
    await completeTurn("p", "u", loaded({}, { items }));
    expect(settled().p_next).toBeUndefined();
  });
});

it("reads a changed answer once, without asking anything", async () => {
  script({ read_answer: () => ({ ...covered(), next_question: draft("business.why_now") }) });
  await learnFromEdit("p", "u", loaded(), "q1");
  expect(purposes()).toEqual(["read_answer"]);
  expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("learn_from_edit", expect.anything());

  mocks.calls = 1;
  await learnFromEdit("p", "u", loaded(), "q1");
  expect(mocks.ask).toHaveBeenCalledTimes(1);
});

describe("the first question", () => {
  it("comes from the client's own idea", async () => {
    script({
      draft_question: (_, input) => {
        expect(input).toMatchObject({
          opening: true,
          client: { name: "ClinicFlow", description: "Clinic booking" },
        });
        return { next_question: draft("definition.overview", "What care does your clinic give?") };
      },
      check_question: (request, input) => {
        expect(input).toMatchObject({ client: { description: "Clinic booking" } });
        return allFine(request, input);
      },
    });
    await startInterview("p", "u");
    expect(settled().p_next).toMatchObject({
      source: "ai",
      text: "What care does your clinic give?",
      basis: { kind: "idea", quote: "Clinic" },
    });
  });
  it("is a prepared one when AI is down, so discovery still starts", async () => {
    script({ draft_question: () => "timeout" });
    await startInterview("p", "u");
    expect(settled().p_next).toMatchObject({
      source: "prepared",
      text: "Could you tell us a little more about ClinicFlow, and what you’d like it to do?",
      basis: { kind: "name", quote: "ClinicFlow" },
    });
  });
  it("starts with the limits of the four parts", async () => {
    script({ draft_question: () => "timeout" });
    await startInterview("p", "u");
    expect(settled()).toMatchObject({
      p_version: 4,
      p_limits: {
        total: 20,
        category: 0,
        categories: { definition: 4, scope: 5, functions: 8, done: 3 },
        clarifications: 2,
      },
    });
  });
});

describe("a question that does not come from the client", () => {
  const next = { ...draft("business.why_now"), based_on: { from: 0, quote: "loyalty points" } };
  it("is never shown, and gets one more try", async () => {
    script({
      read_answer: () => ({ ...covered(), next_question: next }),
      draft_question: () => ({ next_question: next }),
      check_question: allFine,
    });
    await completeTurn("p", "u", loaded());
    expect(purposes().filter((one) => one !== "check_question")).toEqual([
      "read_answer",
      "draft_question",
    ]);
    expect(mocks.refuse.mock.calls.map(([, reasons]) => reasons)).toEqual([
      ["not_grounded"],
      ["not_grounded"],
    ]);
    expect(settled().p_next!.source).toBe("prepared");
  });
  it.each([
    ["assumes", true, "assumes_too_much"],
    ["useful", false, "not_useful"],
  ])("is refused when the check says %s: %s", async (flag, value, reason) => {
    script({
      read_answer: () => ({ ...covered(), next_question: draft("business.why_now") }),
      draft_question: () => "invalid",
      check_question: (_, input) => ({
        questions: input.new.map(() => ({ ...fine, [flag]: value })),
      }),
    });
    await completeTurn("p", "u", loaded());
    expect(mocks.refuse).toHaveBeenCalledWith("read_answer", [reason]);
  });
});

describe("a client who does not understand the question", () => {
  const lost = { findings: [], items: [], skips: [], not_understood: true };
  it("is asked the same thing once more, in simpler words", async () => {
    script({
      read_answer: (_, input) => {
        expect(input).toMatchObject({ may_reword: true });
        return { ...lost, next_question: draft("business.what", "What do you sell?") };
      },
      check_question: (request, input) => {
        // The question they did not understand is no reason to refuse the new one.
        expect(input).toMatchObject({ earlier: [] });
        return allFine(request, input);
      },
    });
    await completeTurn("p", "u", loaded({ text: "I don't understand" }));
    expect(settled()).toMatchObject({
      p_items: { "business.what": "open" },
      p_learned: { findings: [] },
      p_next: { item: "business.what", text: "What do you sell?" },
    });
  });
  it("never gets the very same words again, even when AI is down", async () => {
    const before = loaded({ text: "What do you mean?" });
    const same = (before.questions[0]!.text = prepared("business.what"));
    script({
      read_answer: () => ({ ...lost, next_question: draft("business.what", same) }),
      draft_question: (_, input) => {
        expect(input).toMatchObject({ not_understood: { client_wrote: "What do you mean?" } });
        return "timeout";
      },
    });
    await completeTurn("p", "u", before);
    expect(settled()).toMatchObject({
      p_items: { "business.what": "unresolved" },
      p_next: { item: "business.why_now", source: "prepared" },
    });
  });
  it("is not asked a third time. The review lists it", async () => {
    script({
      read_answer: (_, input) => {
        expect(input).toMatchObject({ may_reword: false });
        return { ...lost, next_question: draft("business.why_now") };
      },
      check_question: allFine,
    });
    const asked = ["business.what", "business.what"];
    await completeTurn("p", "u", loaded({ asked, text: "Still no idea what you mean" }));
    expect(settled()).toMatchObject({
      p_items: { "business.what": "unresolved" },
      p_next: { item: "business.why_now" },
    });
  });
});
