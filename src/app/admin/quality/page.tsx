import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { aiCost, number } from "@/features/admin/parts";
import { KINDS, named, REASONS, RULES } from "@/features/quality/labels";
import { Facts, QualityNav, seconds, share } from "@/features/quality/parts";
import { getNumbers, periodOf, PERIODS } from "@/features/quality/queries";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "AI quality" };

export default async function QualityPage({ searchParams }: PageProps<"/admin/quality">) {
  await requireAdmin();
  const period = periodOf((await searchParams).days);
  const { now, before } = await getNumbers(period);
  const ago = (value: string) =>
    before.work > 0 ? `${value} in the ${period} days before` : undefined;
  const each = (cost: number, count: number) => (count > 0 ? aiCost(cost / count) : "–");
  return (
    <>
      <h1 className="mb-6 text-3xl">AI quality</h1>
      <QualityNav current="/admin/quality" />
      <nav aria-label="Period" className="mb-8 flex flex-wrap gap-2">
        {Object.entries(PERIODS).map(([days, label]) => (
          <Link
            key={days}
            href={`/admin/quality?days=${days}`}
            aria-current={days === period ? "true" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold",
              days === period ? "bg-pine text-white" : "bg-mist text-ink",
            )}
          >
            Last {label}
          </Link>
        ))}
      </nav>
      {now.work === 0 && now.calls === 0 ? (
        <EmptyState
          title="No AI work in this time"
          description="Numbers appear as soon as clients answer questions."
        />
      ) : (
        <div className="grid gap-12">
          <Panel
            title="How it went"
            description="From real interviews. Nothing here is an example."
          >
            <Facts
              facts={[
                {
                  label: "Times AI was needed",
                  value: number(now.work),
                  note: ago(number(before.work)),
                },
                {
                  label: "Went on without AI",
                  value: share(now.fell_back + now.failed, now.work),
                  note: ago(share(before.fell_back + before.failed, before.work)),
                },
                {
                  label: "Usual wait after an answer",
                  value: seconds(now.turn_ms),
                  note: ago(seconds(before.turn_ms)),
                },
                {
                  label: "Slowest waits (1 in 20)",
                  value: seconds(now.turn_slow_ms),
                  note: ago(seconds(before.turn_slow_ms)),
                },
              ]}
            />
          </Panel>

          <Panel
            title="Rules that must never break"
            description="Checked after every piece of AI work."
          >
            <DataList
              caption="Rules that must never break"
              rows={now.rules}
              rowKey={({ rule }) => rule}
              empty={<p className="text-muted">Nothing was checked in this time.</p>}
              columns={[
                { key: "rule", header: "Rule", cell: ({ rule }) => named(RULES, rule) },
                { key: "checked", header: "Checked", cell: ({ checked }) => number(checked) },
                {
                  key: "projects",
                  header: "Result",
                  cell: ({ projects }) =>
                    projects > 0 ? (
                      <Badge tone="danger">
                        {`Broken in ${projects === 1 ? "1 project" : `${number(projects)} projects`}`}
                      </Badge>
                    ) : (
                      <Badge tone="confirmed">Never broken</Badge>
                    ),
                },
              ]}
            />
          </Panel>

          <Panel
            title="Questions we stopped"
            description="AI wrote these, and our checks turned them down before the client saw them. One question can have several reasons."
          >
            <DataList
              caption="Questions we stopped"
              rows={now.refused}
              rowKey={({ reason }) => reason}
              empty={<p className="text-muted">None in this time.</p>}
              columns={[
                { key: "reason", header: "Reason", cell: ({ reason }) => named(REASONS, reason) },
                { key: "times", header: "Times", cell: ({ times }) => number(times) },
              ]}
            />
          </Panel>

          <Panel title="Cost" description="Estimated from OpenAI’s prices on the day of each call.">
            <Facts
              facts={[
                { label: "All AI work", value: aiCost(now.cost), note: ago(aiCost(before.cost)) },
                {
                  label: "For each approved project",
                  value: each(now.approved_cost, now.approved_projects),
                  note: `${number(now.approved_projects)} approved in this time`,
                },
                {
                  label: "For each approved line",
                  value: each(now.approved_cost, now.approved_lines),
                  note: `${number(now.approved_lines)} lines approved`,
                },
              ]}
            />
            {now.unpriced > 0 ? (
              <p className="text-danger mt-4 text-sm font-medium">
                {number(now.unpriced)} calls have no price, so the real cost is higher.
              </p>
            ) : null}
          </Panel>

          <Panel title="What AI did">
            <DataList
              caption="What AI did"
              rows={now.kinds}
              rowKey={({ kind }) => kind}
              empty={<p className="text-muted">Nothing in this time.</p>}
              columns={[
                { key: "kind", header: "Work", cell: ({ kind }) => named(KINDS, kind) },
                { key: "times", header: "Times", cell: ({ times }) => number(times) },
                {
                  key: "without",
                  header: "Without AI",
                  cell: ({ without_ai, times }) => share(without_ai, times),
                },
                { key: "ms", header: "Usual time", cell: ({ ms }) => seconds(ms) },
                {
                  key: "slow",
                  header: "Slowest (1 in 20)",
                  cell: ({ slow_ms }) => seconds(slow_ms),
                },
              ]}
            />
          </Panel>

          <Panel
            title="Models and versions"
            description="A new version means that we changed what we tell the AI."
          >
            <DataList
              caption="Models and versions"
              rows={now.versions}
              rowKey={({ model, prompt_version }) => `${model} ${prompt_version}`}
              empty={<p className="text-muted">No calls in this time.</p>}
              columns={[
                { key: "model", header: "Model", cell: ({ model }) => model },
                { key: "version", header: "Version", cell: ({ prompt_version }) => prompt_version },
                { key: "calls", header: "Calls", cell: ({ calls }) => number(calls) },
                {
                  key: "failed",
                  header: "Failed",
                  cell: ({ failed, calls }) => share(failed, calls),
                },
                {
                  key: "refused",
                  header: "Stopped by us",
                  cell: ({ refused, calls }) => share(refused, calls),
                },
                { key: "ms", header: "Usual time", cell: ({ ms }) => seconds(ms) },
                {
                  key: "cost",
                  header: "Cost of a call",
                  cell: ({ cost, calls }) => aiCost(cost / calls),
                },
              ]}
            />
          </Panel>
        </div>
      )}
    </>
  );
}
