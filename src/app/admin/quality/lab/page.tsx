import type { Metadata } from "next";
import { Panel } from "@/components/ui/panel";
import { aiCost } from "@/features/admin/parts";
import { DIMENSIONS, named, SEVERITIES, VERDICTS } from "@/features/quality/labels";
import { Facts, QualityNav, seconds, StatusBadge } from "@/features/quality/parts";
import { agreement, labCase, listReviews, report } from "@/features/quality/queries";
import { ReviewForm } from "@/features/quality/review-form";
import { WEIGHTS, type Dimension } from "@/features/quality/score";
import { exactTime } from "@/lib/date";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Test clients" };

export default async function LabPage() {
  await requireAdmin();
  const reviews = await listReviews();
  const { summary, settings, results } = report;
  const { opinions, same } = agreement(reviews);
  return (
    <>
      <h1 className="mb-6 text-3xl">Test clients</h1>
      <QualityNav current="/admin/quality/lab" />
      <div className="grid gap-12">
        <Panel
          title="The test this version was released with"
          description={`${exactTime(report.at)}. The clients are made up. ${settings.interviewer} asked the questions, and ${settings.judge} judged them.`}
        >
          <Facts
            facts={[
              { label: "Passed", value: `${summary.passed} of ${summary.cases}` },
              {
                label: "Score, out of 100",
                value: summary.score === null ? "–" : String(summary.score),
                note: "Only for comparing versions",
              },
              {
                label: "People agree with the lab",
                value: opinions > 0 ? `${same} of ${opinions}` : "–",
                note: opinions > 0 ? "All opinions of the team" : "Nobody gave an opinion yet",
              },
              {
                label: "Average time",
                value: seconds(summary.ms),
                note: `${aiCost(summary.usd ?? 0)} for all`,
              },
            ]}
          />
          <ul className="mt-8 grid max-w-3xl gap-3">
            {(Object.keys(WEIGHTS) as Dimension[]).map((key) => (
              <li
                key={key}
                className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[14rem_minmax(0,1fr)_3rem]"
              >
                <span>{DIMENSIONS[key]}</span>
                <span aria-hidden className="bg-mist order-last h-4 rounded-r-sm sm:order-none">
                  <span
                    className="bg-pine block h-full rounded-r-sm"
                    style={{ width: `${summary.dimensions[key] ?? 0}%` }}
                  />
                </span>
                <strong>{summary.dimensions[key] ?? "–"}</strong>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          title="Every test client"
          description="Open one to read what happened, and say what you think. Your opinion changes nothing in any project."
        >
          <ul className="divide-rule border-rule divide-y border-b">
            {results.map((result) => {
              const one = labCase(result.id);
              const said = reviews.filter(({ case_id }) => case_id === result.id);
              return (
                <li key={result.id}>
                  <details>
                    <summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 py-3">
                      <span className="min-w-0 flex-1 basis-60 font-semibold">
                        {one?.scenario ?? result.id}
                      </span>
                      {said.length > 0 ? (
                        <span className="text-muted text-sm">
                          {said.length === 1 ? "1 opinion" : `${said.length} opinions`}
                        </span>
                      ) : null}
                      <span className="text-sm">{result.score ?? "Not scored"}</span>
                      <StatusBadge status={result.status} />
                    </summary>
                    <div className="grid gap-5 pt-2 pb-8">
                      {one ? (
                        <div>
                          <h3 className="font-semibold">{one.client.name}</h3>
                          <p className="mt-1 max-w-2xl">{one.client.idea}</p>
                          <dl className="mt-3 grid max-w-2xl gap-3">
                            {one.answers?.map(({ question, chosen, text, kind }, index) => (
                              <div key={index}>
                                <dt className="text-muted text-sm">{question}</dt>
                                <dd>
                                  {[...(chosen ?? []), text].filter(Boolean).join(". ") || kind}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      ) : null}
                      <div>
                        <h3 className="font-semibold">What it wrote down</h3>
                        {result.output.lines.length > 0 ? (
                          <ul className="mt-1 max-w-2xl list-disc pl-5">
                            {result.output.lines.map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-muted mt-1">Nothing.</p>
                        )}
                      </div>
                      <div>
                        <h3 className="font-semibold">What it asked next</h3>
                        <p className="mt-1 max-w-2xl">{result.output.next ?? "Nothing."}</p>
                      </div>
                      {result.judged || result.missed.length > 0 || result.broken.length > 0 ? (
                        <div>
                          <h3 className="font-semibold">What the lab says</h3>
                          <ul className="text-danger max-w-2xl">
                            {[
                              ...result.broken,
                              ...result.missed,
                              ...(result.judged?.critical ?? []),
                            ].map((fault) => (
                              <li key={fault}>{fault}</li>
                            ))}
                          </ul>
                          <p className="mt-1 max-w-2xl">{result.judged?.why}</p>
                        </div>
                      ) : (
                        <p className="text-muted max-w-2xl">
                          The AI was made to fail here. Our own rules had to catch it, so nobody
                          scored it.
                        </p>
                      )}
                      {said.length > 0 ? (
                        <div>
                          <h3 className="font-semibold">What people say</h3>
                          <ul className="mt-1 grid max-w-2xl gap-3">
                            {said.map((review) => (
                              <li key={review.id}>
                                <strong>{VERDICTS[review.verdict]}</strong>
                                {review.severity
                                  ? ` (${named(SEVERITIES, review.severity)})`
                                  : null}
                                {review.explanation ? `: ${review.explanation}` : null}
                                {review.correction ? (
                                  <span className="block">Better: {review.correction}</span>
                                ) : null}
                                <span className="text-muted block text-sm break-words">
                                  {review.admin_email}, {exactTime(review.created_at)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      <ReviewForm run={report.at} id={result.id} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </>
  );
}
