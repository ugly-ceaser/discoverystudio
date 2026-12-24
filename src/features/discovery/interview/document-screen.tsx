import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { buttonClasses, ButtonLink } from "@/components/ui/button";
import type { getProject } from "@/features/projects/queries";
import { longDate } from "@/lib/date";
import { freePdf } from "@/lib/env";
import type { requireUser } from "@/server/auth";
import { ApproveDocument } from "./document-parts";
import { assembleDocument, getSavedDocument, isCurrent, listDocuments } from "./document-queries";
import { contentsOf } from "./document";
import { canMakePdf } from "./document-pdf";
import { DocumentSheet } from "./document-sheet";
import { getInterview } from "./queries";

type User = Awaited<ReturnType<typeof requireUser>>;
type Project = NonNullable<Awaited<ReturnType<typeof getProject>>>;

/** The assembled PRD to read and approve, or an approved version as it was. */
export async function DocumentScreen({
  project,
  user,
  asked,
}: {
  project: Project;
  user: User;
  /** The version in the address, if there is one. */
  asked?: string;
}) {
  const home = `/projects/${project.id}`;
  const [interview, versions] = await Promise.all([
    getInterview(user.supabase, project.id),
    listDocuments(user.supabase, project.id),
  ]);
  if (!interview) redirect(home);
  const newest = versions[0];
  if (asked !== undefined && !versions.some(({ version }) => String(version) === asked)) notFound();

  const now = await assembleDocument(project, interview);
  const wanted = asked === undefined ? newest?.version : Number(asked);
  const saved = wanted ? await getSavedDocument(user.supabase, project.id, wanted) : null;
  const row = versions.find(({ version }) => version === wanted);
  const current = Boolean(
    now && saved && row && row === newest && isCurrent(row, saved.content, now),
  );
  // Without a version in the address, this is the page for what comes next.
  const show = saved && (current || asked !== undefined) ? saved : null;
  // Something changed, so the first approval comes first.
  if (!show && !now) redirect(interview.state === "review" ? `${home}/review` : home);

  const content = show?.content ?? now!.content;
  const undecided = content.open.some(({ why }) => why === "waiting" || why === "not_prepared");
  const cannotPrint = "We can’t make a PDF yet in the alphabet you wrote in.";
  const sample =
    show && freePdf() && canMakePdf(show.content) ? (
      // A plain link, because this is a file and not a page.
      <a
        href={`${home}/document/pdf?version=${show.version}`}
        className={buttonClasses("primary", "mt-4 min-h-13 w-full px-8 text-base")}
      >
        Download the PDF (test site only)
      </a>
    ) : null;
  const others = versions.filter(({ version }) => version !== show?.version);
  return (
    <div
      data-fill
      className="xl:grid xl:min-h-dvh xl:grid-cols-[1fr_22rem] 2xl:grid-cols-[1fr_28rem]"
    >
      <div className="bg-mist min-w-0 px-3 py-6 sm:px-8 sm:py-8 xl:px-8 2xl:px-12">
        <Link
          href={home}
          className="text-pine mb-4 ml-2 inline-flex min-h-11 items-center text-sm font-semibold break-words underline underline-offset-4 sm:ml-0"
        >
          {project.name ?? "Your project"}
        </Link>
        <DocumentSheet
          content={content}
          version={show?.version ?? (newest?.version ?? 0) + 1}
          approvedAt={show?.approved_at ?? null}
        />
      </div>
      <aside aria-labelledby="approval" className="px-5 py-8 sm:px-8 2xl:px-12">
        <div className="max-w-xl xl:sticky xl:top-8 xl:max-h-[calc(100dvh-4rem)] xl:overflow-y-auto xl:p-1">
          {show && current ? (
            <>
              <h2 id="approval" tabIndex={-1} className="text-2xl outline-none">
                Approved by you
              </h2>
              <p className="mt-3 leading-relaxed">
                You approved version {show.version} on {longDate(show.approved_at)}. Next comes the
                PDF, for $8. {canMakePdf(show.content) ? "You can’t pay for it yet." : cannotPrint}
              </p>
              {sample}
            </>
          ) : show ? (
            <>
              <h2 id="approval" tabIndex={-1} className="text-2xl outline-none">
                Version {show.version}
              </h2>
              <p className="mt-3 leading-relaxed">
                You approved this on {longDate(show.approved_at)}. Your project has changed since.
              </p>
              {sample}
              <ButtonLink
                href={now ? `${home}/document` : `${home}/review`}
                className="mt-4 min-h-13 w-full px-8 text-base"
              >
                {now ? "See the latest version" : "Go to your review"}
              </ButtonLink>
            </>
          ) : (
            <>
              <h2 id="approval" tabIndex={-1} className="text-2xl outline-none">
                Is this what you want built?
              </h2>
              <p className="mt-3 leading-relaxed">
                Read it as a whole. It says exactly what you approved, in one place, for the people
                who will build it.
                {newest ? " It changed since you last approved it." : ""}
              </p>
              {undecided ? (
                <p className="bg-clay-wash mt-4 rounded-md px-5 py-4 leading-relaxed">
                  You haven’t decided on all of our suggestions. Those stay open questions until you
                  do.{" "}
                  <Link
                    href={`${home}/suggestions`}
                    className="text-clay font-semibold underline underline-offset-4"
                  >
                    See our suggestions
                  </Link>
                </p>
              ) : null}
              <ApproveDocument
                project={project.id}
                approval={now!.approval}
                fingerprint={now!.fingerprint}
              />
              <p className="text-muted mt-4 leading-relaxed">
                Approving is free. You can then get it as a PDF for $8, once that part is ready.
              </p>
            </>
          )}
          {!show || current ? (
            <>
              <ButtonLink
                href={`${home}/review`}
                variant="secondary"
                className="mt-4 min-h-12 w-full"
              >
                Change something
              </ButtonLink>
              <Link
                href={`${home}/suggestions`}
                className="text-pine mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
              >
                Change what you decided on our suggestions
              </Link>
            </>
          ) : null}
          <nav aria-label="In this document" className="border-rule mt-6 border-t pt-4">
            <h3 className="text-base">In this document</h3>
            <ul className="mt-1">
              {contentsOf(content).map(({ id, title, opens }) => (
                <li key={id}>
                  {opens ? <p className="text-muted pt-3 text-sm">{opens}</p> : null}
                  <a
                    href={`#${id}`}
                    className="flex min-h-11 items-center py-1 underline-offset-4 hover:underline xl:min-h-9"
                  >
                    {title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          {others.length > 0 ? (
            <div className="border-rule mt-4 border-t pt-4">
              <h3 className="text-base">Versions you approved</h3>
              <ul className="mt-1">
                {others.map(({ version, approved_at }) => (
                  <li key={version}>
                    <Link
                      href={`${home}/document?version=${version}`}
                      className="text-pine inline-flex min-h-11 items-center underline underline-offset-4"
                    >
                      Version {version}, {longDate(approved_at)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
