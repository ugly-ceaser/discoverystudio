import type { Metadata } from "next";
import Link from "next/link";
import { actionColumns, AdminList, textLink } from "@/features/admin/parts";
import { listActions, listQuery } from "@/features/admin/queries";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Admin log" };

export default async function AdminLogPage({ searchParams }: PageProps<"/admin/log">) {
  await requireAdmin();
  const query = listQuery({ page: (await searchParams).page });
  return (
    <AdminList
      path="/admin/log"
      title="Admin log"
      query={query}
      {...await listActions(query)}
      rowKey={({ id }) => id}
      empty="Everything an admin changes is kept here, and nobody can edit it."
      columns={[
        ...actionColumns,
        {
          key: "project",
          header: "Project",
          cell: ({ project_id }) =>
            project_id ? (
              <Link href={`/admin/projects/${project_id}?view=records`} className={textLink}>
                Open project
              </Link>
            ) : (
              "–"
            ),
        },
      ]}
    />
  );
}
