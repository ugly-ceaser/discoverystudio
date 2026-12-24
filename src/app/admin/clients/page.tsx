import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { AdminList, textLink } from "@/features/admin/parts";
import { CLIENT_FILTERS, listClients, listQuery } from "@/features/admin/queries";
import { exactTime } from "@/lib/date";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Clients" };

export default async function AdminClientsPage({ searchParams }: PageProps<"/admin/clients">) {
  await requireAdmin();
  const query = listQuery(await searchParams, CLIENT_FILTERS);
  return (
    <AdminList
      path="/admin/clients"
      title="Clients"
      searchLabel="Search by email"
      filters={CLIENT_FILTERS}
      query={query}
      {...await listClients(query)}
      rowKey={({ email }) => email}
      empty="A client appears when somebody sends their first idea."
      columns={[
        {
          key: "email",
          header: "Email",
          cell: ({ email, opened }) => (
            <span className="block max-w-sm break-words">
              {email} {opened ? null : <Badge tone="suggested">Never opened their link</Badge>}
            </span>
          ),
        },
        {
          key: "projects",
          header: "Projects",
          cell: ({ email, projects }) =>
            projects > 0 ? (
              <Link
                href={`/admin/projects?q=${encodeURIComponent(email)}`}
                className={textLink}
                aria-label={`${projects} projects of ${email}`}
              >
                {projects}
              </Link>
            ) : (
              "0"
            ),
        },
        { key: "paid", header: "Documents paid", cell: ({ paid }) => paid },
        { key: "first", header: "First idea", cell: ({ first_at }) => exactTime(first_at) },
        { key: "last", header: "Last activity", cell: ({ last_at }) => exactTime(last_at) },
      ]}
    />
  );
}
