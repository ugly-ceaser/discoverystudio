import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { AdminList, textLink } from "@/features/admin/parts";
import { listMessages, listQuery } from "@/features/admin/queries";
import { exactTime } from "@/lib/date";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Messages" };

export default async function AdminMessagesPage({ searchParams }: PageProps<"/admin/messages">) {
  await requireAdmin();
  const query = listQuery(await searchParams);
  return (
    <AdminList
      path="/admin/messages"
      title="Messages"
      searchLabel="Search in messages"
      query={query}
      {...await listMessages(query)}
      rowKey={({ id }) => id}
      empty="Questions from the contact page appear here. They are also emailed to your team."
      columns={[
        {
          key: "from",
          header: "From",
          cell: ({ name, email, sent_at }) => (
            <span className="block max-w-56 break-words">
              {name}
              <br />
              <a href={`mailto:${encodeURIComponent(email)}`} className={textLink}>
                {email}
              </a>
              {sent_at ? null : (
                <>
                  <br />
                  <Badge tone="danger">Not emailed to you</Badge>
                </>
              )}
            </span>
          ),
        },
        {
          key: "message",
          header: "Message",
          cell: ({ message }) => (
            <span className="block max-w-xl break-words whitespace-pre-wrap">{message}</span>
          ),
        },
        { key: "when", header: "When", cell: ({ created_at }) => exactTime(created_at) },
      ]}
    />
  );
}
