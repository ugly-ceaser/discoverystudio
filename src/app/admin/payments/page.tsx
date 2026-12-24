import type { Metadata } from "next";
import Link from "next/link";
import { AdminList, paymentColumns, textLink } from "@/features/admin/parts";
import { listPayments, listQuery, PAYMENT_FILTERS } from "@/features/admin/queries";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Payments" };

export default async function AdminPaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  await requireAdmin();
  const query = listQuery(await searchParams, PAYMENT_FILTERS);
  return (
    <AdminList
      path="/admin/payments"
      title="Payments"
      searchLabel="Search by project, email or Paystack reference"
      filters={PAYMENT_FILTERS}
      query={query}
      {...await listPayments(query)}
      rowKey={({ id }) => id}
      empty="A payment appears when a client presses Pay."
      columns={[
        {
          key: "project",
          header: "Project",
          cell: ({ project_id, name, email, version }) =>
            project_id ? (
              <span className="block max-w-xs break-words">
                <Link href={`/admin/projects/${project_id}?view=records`} className={textLink}>
                  {name ?? "Unnamed project"}
                </Link>
                , version {version}
                <br />
                {email}
              </span>
            ) : (
              "Deleted project"
            ),
        },
        ...paymentColumns,
      ]}
    />
  );
}
