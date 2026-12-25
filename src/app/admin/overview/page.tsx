import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/ui/panel";
import { AiTable, naira, number, textLink } from "@/features/admin/parts";
import { getOverview, type Problem } from "@/features/admin/queries";
import { exactTime } from "@/lib/date";
import { dollars } from "@/lib/money";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Overview" };

const steps = [
  ["ideas", "Sent an idea"],
  ["opened", "Opened their link"],
  ["started", "Started answering"],
  ["finished", "Finished answering"],
  ["documented", "Approved a document"],
  ["paid", "Paid"],
] as const;

const problems: Record<Problem["kind"], (times: number) => string> = {
  link_email: () =>
    "Their first link was not sent. They can ask for a new one on the sign-in page.",
  enquiry_email: () =>
    "Their question from the contact page didn’t reach your inbox. Read it under Messages.",
  document_email: () =>
    "They paid, but the PDF email was not sent. Send it again from the project.",
  ai: (times) =>
    `${times === 1 ? "1 AI request" : `${number(times)} AI requests`} failed in the last 7 days. The interview carries on with prepared questions.`,
};

export default async function OverviewPage() {
  await requireAdmin();
  const { live, numbers, problems: found } = await getOverview();
  const { payments, ai, ideas } = numbers;
  return (
    <>
      <h1 className="mb-8 text-3xl">Overview</h1>
      <div className="grid gap-12">
        <Panel title="How far ideas get" description="Every idea sent in the last 30 days.">
          <ol className="grid gap-3">
            {steps.map(([key, label]) => (
              <li
                key={key}
                className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[12rem_minmax(0,1fr)_7rem]"
              >
                <span>{label}</span>
                <span aria-hidden className="bg-mist order-last h-5 rounded-r-sm sm:order-none">
                  <span
                    className="bg-pine block h-full rounded-r-sm"
                    style={{ width: `${ideas > 0 ? (numbers[key] / ideas) * 100 : 0}%` }}
                  />
                </span>
                <span>
                  <strong>{number(numbers[key])}</strong>
                  {ideas > 0 && key !== "ideas" ? (
                    <span className="text-muted">
                      {" "}
                      ({Math.round((numbers[key] / ideas) * 100)}%)
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel
          title={live ? "Paid" : "Paid, in test mode"}
          description={
            live
              ? "The last 30 days, before Paystack’s fees."
              : "The last 30 days. No real money moved."
          }
        >
          <p className="text-pine text-4xl font-bold">{dollars(payments.usd_cents)}</p>
          <p className="text-muted mt-1">
            {payments.count === 1 ? "1 document" : `${number(payments.count)} documents`},{" "}
            {naira(payments.amount)}
          </p>
        </Panel>

        <Panel title="Needs a look">
          {found.rows.length === 0 ? (
            <p>Nothing went wrong lately.</p>
          ) : (
            <>
              <ul className="divide-rule border-rule divide-y border-b">
                {found.rows.map(({ kind, project_id, email, name, times, at }) => (
                  <li key={`${kind}-${project_id ?? email}-${at}`} className="py-3">
                    <p className="font-semibold break-words">
                      {project_id ? (
                        <Link
                          href={`/admin/projects/${project_id}?view=records`}
                          className={textLink}
                        >
                          {name ?? "Unnamed project"}
                        </Link>
                      ) : (
                        email
                      )}
                    </p>
                    <p>{problems[kind](times)}</p>
                    <p className="text-muted text-sm break-words">
                      {project_id ? `${email}, ` : null}
                      {exactTime(at)}
                    </p>
                  </li>
                ))}
              </ul>
              {found.total > found.rows.length ? (
                <p className="text-muted mt-3 text-sm">
                  And {number(found.total - found.rows.length)} more.
                </p>
              ) : null}
            </>
          )}
        </Panel>

        <Panel title="AI use" description="The last 30 days, for all projects.">
          <AiTable rows={ai} caption="AI use in the last 30 days" />
        </Panel>
      </div>
    </>
  );
}
