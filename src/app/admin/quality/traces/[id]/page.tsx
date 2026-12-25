import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { DataList } from "@/components/ui/data-list";
import { Panel } from "@/components/ui/panel";
import { aiCost, number, textLink } from "@/features/admin/parts";
import { KINDS, named, OPERATIONS, REASONS, RULES } from "@/features/quality/labels";
import { QualityNav, seconds, TraceBadge } from "@/features/quality/parts";
import { getTrace } from "@/features/quality/queries";
import { exactTime } from "@/lib/date";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "One piece of AI work" };

export default async function TracePage({ params }: PageProps<"/admin/quality/traces/[id]">) {
  await requireAdmin();
  const found = await getTrace((await params).id);
  if (!found) notFound();
  const { trace, steps, calls, checks } = found;
  const from = new Date(trace.started_at).getTime();
  const after = (at: string) => seconds(Math.max(0, new Date(at).getTime() - from));
  const broken = checks.filter(({ passed }) => !passed);
  return (
    <>
      <QualityNav current="/admin/quality/traces" />
      <h1 className="text-3xl">{named(KINDS, trace.kind)}</h1>
      <p className="text-muted mt-3 mb-4">
        <Link href={`/admin/projects/${trace.project_id}?view=records`} className={textLink}>
          {trace.name ?? "Unnamed project"}
        </Link>
        , {exactTime(trace.started_at)}, took {seconds(trace.duration_ms)}
      </p>
      <TraceBadge {...trace} />
      {trace.error ? <p className="mt-4 text-sm">Error: {trace.error}</p> : null}
      <div className="mt-10 grid gap-12">
        <Panel
          title="Step by step"
          description="What the client wrote is never kept here, only what happened."
        >
          <DataList
            caption="Steps"
            rows={steps}
            rowKey={({ id }) => id}
            empty={<p className="text-muted">No steps were recorded.</p>}
            columns={[
              { key: "at", header: "Began after", cell: ({ started_at }) => after(started_at) },
              {
                key: "step",
                header: "Step",
                cell: ({ operation }) => named(OPERATIONS, operation),
              },
              {
                key: "status",
                header: "Result",
                cell: ({ status }) => (
                  <Badge
                    tone={
                      status === "ok" ? "confirmed" : status === "refused" ? "suggested" : "danger"
                    }
                  >
                    {{ ok: "Fine", refused: "Turned down" }[status] ?? "Failed"}
                  </Badge>
                ),
              },
              { key: "ms", header: "Took", cell: ({ duration_ms }) => seconds(duration_ms) },
              {
                key: "detail",
                header: "Details",
                cell: ({ detail }) => (
                  <span className="break-words">
                    {Object.entries(detail as Record<string, unknown>)
                      // Our own ids say nothing to a reader.
                      .filter(([key, value]) => key !== "call" && value !== null)
                      .map(
                        ([key, value]) =>
                          `${key.replaceAll("_", " ")}: ${[value].flat().join(", ") || "none"}`,
                      )
                      .join("; ") || "–"}
                  </span>
                ),
              },
            ]}
          />
        </Panel>
        <Panel title="Calls to the AI">
          <DataList
            caption="Calls to the AI"
            rows={calls}
            rowKey={({ id }) => id}
            empty={<p className="text-muted">AI was not called.</p>}
            columns={[
              {
                key: "purpose",
                header: "For",
                cell: ({ purpose }) => purpose.replaceAll("_", " "),
              },
              {
                key: "model",
                header: "Model",
                cell: ({ model, prompt_version }) => `${model}, version ${prompt_version}`,
              },
              {
                key: "outcome",
                header: "Result",
                cell: ({ outcome, error, refused, attempt }) => (
                  <>
                    {outcome === "ok" ? "Answered" : `${outcome}${error ? ` (${error})` : ""}`}
                    {attempt > 1 ? `, try ${attempt}` : null}
                    {refused?.map((reason) => (
                      <span key={reason} className="text-clay block">
                        {named(REASONS, reason)}
                      </span>
                    ))}
                  </>
                ),
              },
              { key: "ms", header: "Took", cell: ({ latency_ms }) => seconds(latency_ms) },
              {
                key: "tokens",
                header: "Tokens",
                cell: ({ input_tokens, output_tokens }) =>
                  input_tokens === null ? "–" : number(input_tokens + (output_tokens ?? 0)),
              },
              {
                key: "cost",
                header: "Cost",
                cell: ({ cost_usd }) => (cost_usd === null ? "–" : aiCost(cost_usd)),
              },
            ]}
          />
        </Panel>
        <Panel title="Rules checked afterwards">
          {broken.length > 0 ? (
            <ul className="grid gap-2">
              {broken.map(({ rule, found }) => (
                <li key={rule}>
                  <Badge tone="danger">Broken</Badge> {named(RULES, rule)} ({number(found)})
                </li>
              ))}
            </ul>
          ) : checks.length > 0 ? (
            <p>All {number(checks.length)} rules held.</p>
          ) : (
            <p className="text-muted">No rules were checked.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
