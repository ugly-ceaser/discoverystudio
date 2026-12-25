import type { Metadata } from "next";
import Link from "next/link";
import { AdminList, aiCost, textLink } from "@/features/admin/parts";
import { listQuery } from "@/features/admin/queries";
import { KINDS, named } from "@/features/quality/labels";
import { QualityNav, seconds, TraceBadge } from "@/features/quality/parts";
import { listTraces, TRACE_FILTERS } from "@/features/quality/queries";
import { exactTime } from "@/lib/date";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "AI work" };

export default async function TracesPage({ searchParams }: PageProps<"/admin/quality/traces">) {
  await requireAdmin();
  const query = listQuery(await searchParams, TRACE_FILTERS);
  return (
    <>
      <QualityNav current="/admin/quality/traces" />
      <AdminList
        path="/admin/quality/traces"
        title="AI work"
        searchLabel="Search by project name"
        filters={TRACE_FILTERS}
        query={query}
        {...await listTraces(query)}
        rowKey={({ id }) => id}
        empty="Every piece of AI work appears here, and is kept for 180 days."
        columns={[
          {
            key: "kind",
            header: "Work",
            cell: ({ id, kind }) => (
              <Link href={`/admin/quality/traces/${id}`} className={textLink}>
                {named(KINDS, kind)}
              </Link>
            ),
          },
          { key: "name", header: "Project", cell: ({ name }) => name ?? "Unnamed project" },
          { key: "status", header: "Result", cell: (row) => <TraceBadge {...row} /> },
          { key: "when", header: "When", cell: ({ started_at }) => exactTime(started_at) },
          { key: "ms", header: "Took", cell: ({ duration_ms }) => seconds(duration_ms) },
          { key: "cost", header: "Cost", cell: ({ cost }) => aiCost(cost) },
        ]}
      />
    </>
  );
}
