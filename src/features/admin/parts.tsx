import Link from "next/link";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { DataList, type Column } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/field";
import { PROJECT_TYPES, type ProjectType } from "@/features/projects/schema";
import { exactTime } from "@/lib/date";
import { dollars } from "@/lib/money";
import {
  PAGE_SIZE,
  STAGES,
  type AdminAction,
  type AdminPayment,
  type AiUse,
  type ListQuery,
  type Stage,
} from "./queries";

const whole = new Intl.NumberFormat("en-GB");
export const number = (value: number) => whole.format(value);
export const naira = (kobo: number) => `₦${whole.format(kobo / 100)}`;
/** AI costs fractions of a cent, so two digits would often say nothing. */
export const aiCost = (usd: number) =>
  usd === 0 ? "$0" : usd < 0.001 ? "< $0.001" : `$${usd.toFixed(3)}`;
export const typeName = (type: string | null) => PROJECT_TYPES[type as ProjectType] ?? null;

export const textLink = "text-pine font-semibold underline underline-offset-4";

const stageTones: Partial<Record<Stage, Tone>> = {
  review: "suggested",
  approved: "suggested",
  documented: "confirmed",
  paid: "confirmed",
};
export const StageBadge = ({ stage }: { stage: Stage }) => (
  <Badge tone={stageTones[stage]}>{STAGES[stage]}</Badge>
);

const address = (path: string, { search, filter }: ListQuery, page: number) => {
  const query = new URLSearchParams();
  if (search) query.set("q", search);
  if (filter) query.set("show", filter);
  if (page > 1) query.set("page", String(page));
  return query.size > 0 ? `${path}?${query}` : path;
};

/** A list that can be searched, filtered and paged. Everything is in the address, so it can be shared. */
export function AdminList<T>({
  path,
  title,
  searchLabel,
  filterLabel = "Show",
  filters,
  query,
  rows,
  total,
  columns,
  rowKey,
  empty,
}: {
  path: string;
  title: string;
  searchLabel?: string;
  filterLabel?: string;
  filters?: Record<string, string>;
  query: ListQuery;
  rows: T[];
  total: number;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  /** Shown when there is nothing at all yet. */
  empty: string;
}) {
  const { search, filter, page } = query;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const narrowed = Boolean(search || filter || page > 1);
  return (
    <>
      <h1 className="mb-6 text-3xl">{title}</h1>
      {searchLabel ? (
        <form action={path} role="search" className="mb-6 flex flex-wrap items-end gap-3">
          <label className="grid min-w-0 flex-1 basis-64 gap-1.5 text-sm font-semibold">
            {searchLabel}
            <Input type="search" name="q" defaultValue={search} maxLength={100} />
          </label>
          {filters ? (
            <label className="grid basis-48 gap-1.5 text-sm font-semibold max-sm:grow">
              {filterLabel}
              <Select name="show" defaultValue={filter}>
                <option value="">All</option>
                {Object.entries(filters).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
          <Button type="submit">Search</Button>
          {narrowed ? (
            <Link href={path} className={`${textLink} inline-flex min-h-11 items-center text-sm`}>
              Clear
            </Link>
          ) : null}
        </form>
      ) : null}
      {rows.length > 0 ? (
        <p className="text-muted mb-2 text-sm">
          {number((page - 1) * PAGE_SIZE + 1)} to {number((page - 1) * PAGE_SIZE + rows.length)} of{" "}
          {number(total)}
        </p>
      ) : null}
      <DataList
        caption={title}
        rows={rows}
        columns={columns}
        rowKey={rowKey}
        empty={
          <EmptyState
            title={narrowed ? "Nothing found" : "Nothing here yet"}
            description={narrowed ? "Try other words, or clear the search." : empty}
          />
        }
      />
      {rows.length > 0 && pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-3">
          {page > 1 ? (
            <ButtonLink variant="secondary" href={address(path, query, page - 1)}>
              Previous
            </ButtonLink>
          ) : null}
          {page < pages ? (
            <ButtonLink variant="secondary" href={address(path, query, page + 1)}>
              Next
            </ButtonLink>
          ) : null}
          <p className="text-muted text-sm">
            Page {number(page)} of {number(pages)}
          </p>
        </nav>
      ) : null}
    </>
  );
}

const paymentStates: Record<string, { tone?: Tone; text: string }> = {
  paid: { tone: "confirmed", text: "Paid" },
  started: { text: "Not finished" },
  failed: { tone: "danger", text: "Failed" },
};

export const paymentColumns: Column<AdminPayment>[] = [
  {
    key: "status",
    header: "Status",
    cell: ({ status, live }) => (
      <span className="flex flex-wrap gap-1">
        <Badge tone={paymentStates[status]?.tone}>{paymentStates[status]?.text ?? status}</Badge>
        {live ? null : <Badge>Test</Badge>}
      </span>
    ),
  },
  {
    key: "amount",
    header: "Amount",
    cell: ({ usd_cents, amount }) => (
      <>
        <span className="font-semibold">{dollars(usd_cents)}</span>
        <br />
        {naira(amount)}
      </>
    ),
  },
  {
    key: "when",
    header: "When",
    cell: ({ created_at, paid_at }) => exactTime(paid_at ?? created_at),
  },
  {
    key: "email",
    header: "PDF email",
    cell: ({ status, emailed_at }) =>
      status !== "paid" ? (
        "–"
      ) : emailed_at ? (
        exactTime(emailed_at)
      ) : (
        <Badge tone="danger">Not sent</Badge>
      ),
  },
  {
    key: "reference",
    header: "Paystack reference",
    cell: ({ reference }) => <span className="break-all">{reference}</span>,
  },
];

const purposes: Record<string, string> = {
  read_answer: "Reading answers",
  draft_question: "Writing questions",
  check_question: "Checking questions",
  check_skip: "Checking skipped topics",
  explain_question: "Explaining questions",
  check_conflicts: "Comparing answers",
  write_summary: "Writing summaries",
  suggest: "Writing suggestions",
};

export function AiTable({ rows, caption }: { rows: AiUse[]; caption: string }) {
  const total = rows.reduce(
    (sum, { calls, failed, tokens, cost }) => ({
      purpose: "Total",
      calls: sum.calls + calls,
      failed: sum.failed + failed,
      tokens: sum.tokens + tokens,
      cost: sum.cost + cost,
    }),
    { purpose: "Total", calls: 0, failed: 0, tokens: 0, cost: 0 },
  );
  return (
    <DataList
      caption={caption}
      rows={rows.length > 1 ? [...rows, total] : rows}
      rowKey={({ purpose }) => purpose}
      empty={<p className="text-muted">AI hasn’t been used yet.</p>}
      columns={[
        {
          key: "purpose",
          header: "Used for",
          cell: ({ purpose }) =>
            purpose === "Total" ? <strong>Total</strong> : (purposes[purpose] ?? purpose),
        },
        { key: "calls", header: "Calls", cell: ({ calls }) => number(calls) },
        {
          key: "failed",
          header: "Failed",
          cell: ({ calls, failed }) =>
            failed > 0
              ? `${number(failed)} (${Math.max(1, Math.round((failed / calls) * 100))}%)`
              : "0",
        },
        { key: "tokens", header: "Tokens", cell: ({ tokens }) => number(tokens) },
        { key: "cost", header: "Cost, estimated", cell: ({ cost }) => aiCost(cost) },
      ]}
    />
  );
}

const actionText: Record<string, string> = {
  reopen_discovery: "Allowed 5 more questions",
  resend_document: "Emailed the PDF again",
  open_project: "Read the project",
};
function whatHappened({ action, detail }: AdminAction) {
  if (action !== "set_price") return actionText[action] ?? action;
  const { from, to } = detail as { from: number; to: number };
  return `Changed the price from ${dollars(from)} to ${dollars(to)}`;
}

export const actionColumns: Column<AdminAction>[] = [
  { key: "when", header: "When", cell: ({ created_at }) => exactTime(created_at) },
  { key: "who", header: "Who", cell: ({ admin_email }) => admin_email },
  { key: "what", header: "What", cell: whatHappened },
  { key: "why", header: "Reason", cell: ({ reason }) => reason ?? "–" },
];
