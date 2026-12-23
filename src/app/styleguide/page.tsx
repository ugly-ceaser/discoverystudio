import type { Metadata } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { Evidence } from "@/components/ui/evidence";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { InteractiveExamples } from "./interactive-examples";

export const metadata: Metadata = { title: "Style guide", robots: { index: false, follow: false } };

const answer =
  "Our drivers call the office all day, so customers need to see where their order is without ringing us.";
const quote = "customers need to see where their order is";

const rows = [
  {
    id: "1",
    name: "Customers can view their order status",
    tone: "confirmed",
    status: "Confirmed",
  },
  { id: "2", name: "Send a message when an order is late", tone: "suggested", status: "Suggested" },
] as const;

export default function StyleGuidePage() {
  return (
    <AppShell navLabel="Style guide" nav={[{ href: "/styleguide", label: "Components" }]}>
      <PageHeader
        title="Style guide"
        description="Shared Discovery Studio components with sample content."
      />
      <div className="flex flex-col gap-12">
        <Panel title="Buttons">
          <div className="flex flex-wrap gap-3">
            <Button>Save and continue</Button>
            <Button variant="secondary">Pause discovery</Button>
            <Button variant="quiet">Skip topic</Button>
            <Button variant="danger">Reject requirement</Button>
            <Button pending>Saving</Button>
          </div>
        </Panel>
        <Panel title="Form fields">
          <div className="grid max-w-xl gap-6">
            <Field label="Project name" hint="You can change this later.">
              {(props) => <Input {...props} name="project" />}
            </Field>
            <Field label="Email" error="Enter an email address, like name@example.com.">
              {(props) => <Input {...props} type="email" defaultValue="name@" />}
            </Field>
            <Field label="Project type">
              {(props) => (
                <Select {...props}>
                  <option>Web app</option>
                  <option>Mobile app</option>
                </Select>
              )}
            </Field>
            <Field label="What problem should this product solve?">
              {(props) => <Textarea {...props} />}
            </Field>
          </div>
        </Panel>
        <Panel title="Evidence" description="Yellow is reserved for the client’s own words.">
          <Evidence
            text={answer}
            start={answer.indexOf(quote)}
            end={answer.indexOf(quote) + quote.length}
          />
        </Panel>
        <Panel title="List and status">
          <DataList
            caption="Sample requirements"
            rows={[...rows]}
            rowKey={(r) => r.id}
            empty={null}
            columns={[
              { key: "name", header: "Requirement", cell: (r) => r.name },
              {
                key: "status",
                header: "Status",
                cell: (r) => <Badge tone={r.tone}>{r.status}</Badge>,
              },
            ]}
          />
        </Panel>
        <Panel title="Empty state">
          <EmptyState
            title="No projects yet"
            description="Create a project to start describing what you want built."
            action={<Button>Create project</Button>}
          />
        </Panel>
        <Panel title="Dialog and messages">
          <InteractiveExamples />
        </Panel>
      </div>
    </AppShell>
  );
}
