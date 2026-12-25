import { beforeEach, describe, expect, it, vi } from "vitest";
import { fellBack, here, step, traced } from "./trace";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), log: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/log", () => ({ log: { error: mocks.log } }));

type Saved = {
  p_trace: Record<string, unknown>;
  p_steps: { id: string; parent: string; operation: string; status: string; detail: object }[];
};
const saved = (at = 0) => mocks.rpc.mock.calls[at]![1] as Saved;
const about = { project: "p1", kind: "turn" } as const;

beforeEach(() => {
  mocks.log.mockReset();
  mocks.rpc.mockReset().mockResolvedValue({ error: null });
});

describe("traced", () => {
  it("links each step, and each call, to what it was part of", async () => {
    let call: ReturnType<typeof here> = {};
    const result = await traced(about, () =>
      step("QUESTION_VALIDATION", async (note) => {
        note({ problems: ["jargon"] }, true);
        await step("CONTEXT_RETRIEVAL", () => (call = here()));
        return "kept";
      }),
    );
    expect(result).toBe("kept");
    const { p_trace, p_steps } = saved();
    const [inner, outer] = p_steps;
    expect(p_trace).toMatchObject({ project: "p1", kind: "turn", status: "ok" });
    expect(outer).toMatchObject({ parent: p_trace.id, status: "refused" });
    expect(outer!.detail).toEqual({ problems: ["jargon"] });
    expect(inner).toMatchObject({ parent: outer!.id, operation: "CONTEXT_RETRIEVAL" });
    expect(call).toEqual({ trace: p_trace.id, parent: inner!.id });
  });

  it("keeps work at the same time apart", async () => {
    const one = (project: string) =>
      traced({ project, kind: "turn" }, async () => {
        await new Promise((done) => setTimeout(done, 5));
        return here().trace;
      });
    const [a, b] = await Promise.all([one("a"), one("b")]);
    expect(a).not.toBe(b);
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
  });

  it("names the step that failed, passes the error on and never keeps its message", async () => {
    const work = () =>
      traced(about, () =>
        step("KNOWLEDGE_EXTRACTION", () => {
          throw new TypeError("We run a clinic");
        }),
      );
    await expect(work()).rejects.toThrow("We run a clinic");
    expect(saved().p_trace).toMatchObject({ status: "failed", error: "TypeError" });
    expect(saved().p_steps).toMatchObject([
      { operation: "KNOWLEDGE_EXTRACTION", status: "failed", detail: { error: "TypeError" } },
    ]);
    expect(JSON.stringify(mocks.rpc.mock.calls)).not.toContain("clinic");
  });

  it("says when the client went on without AI", async () => {
    await traced(about, async () => fellBack());
    expect(saved().p_trace).toMatchObject({ status: "fell_back" });
  });

  it("tries again with the same id, and then lets the work go on", async () => {
    mocks.rpc
      .mockRejectedValueOnce(new Error("lost"))
      .mockResolvedValueOnce({ error: { code: "x" } });
    expect(await traced(about, async () => "done")).toBe("done");
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    expect(saved(1).p_trace.id).toBe(saved(0).p_trace.id);
    expect(mocks.log).toHaveBeenCalledOnce();
  });

  it("makes one trace of work inside work", async () => {
    await traced(about, () => traced({ project: "p1", kind: "read_edit" }, async () => {}));
    expect(mocks.rpc).toHaveBeenCalledOnce();
  });

  it("stays out of the way without a trace", async () => {
    expect(await step("FINAL_OUTPUT", () => 1)).toBe(1);
    expect(here()).toEqual({});
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
