import type { Metadata } from "next";
import Link from "next/link";
import { AdminList, aiCost, StageBadge, textLink } from "@/features/admin/parts";
import { listProjects, listQuery, STAGES } from "@/features/admin/queries";
import { exactTime } from "@/lib/date";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Projects" };

export default async function AdminProjectsPage({ searchParams }: PageProps<"/admin/projects">) {
  await requireAdmin();
  const query = listQuery(await searchParams, STAGES);
  return (
    <AdminList
      path="/admin/projects"
      title="Projects"
      searchLabel="Search by project, company, email or idea"
      filterLabel="Stage"
      filters={STAGES}
      query={query}
      {...await listProjects(query)}
      rowKey={({ id }) => id}
      empty="A project appears when a client opens their first link."
      columns={[
        {
          key: "project",
          header: "Project",
          cell: ({ id, name, email }) => (
            <span className="block max-w-xs break-words">
              <Link href={`/admin/projects/${id}`} className={textLink}>
                {name ?? "Unnamed project"}
              </Link>
              <br />
              {email}
            </span>
          ),
        },
        { key: "stage", header: "Stage", cell: ({ stage }) => <StageBadge stage={stage} /> },
        {
          key: "questions",
          header: "Questions",
          cell: ({ questions, max_questions }) =>
            max_questions > 0 ? `${questions} of ${max_questions}` : "–",
        },
        { key: "ai", header: "AI cost", cell: ({ ai_cost }) => aiCost(ai_cost) },
        { key: "at", header: "Last activity", cell: ({ updated_at }) => exactTime(updated_at) },
      ]}
    />
  );
}
