import "server-only";

import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactElement, ReactNode } from "react";
import { longDate } from "@/lib/date";
import {
  headings,
  mark,
  openIn,
  sourcesOf,
  type Blueprint,
  type BlueprintGroup,
} from "./blueprint";
import { type DocumentContent, type DocumentSection } from "./document";
import { about, color, Facts, Logo, LONG, Title, Words } from "./pdf-parts";

/** The Product Blueprint for print: one calm column, and the evidence at the back. */

const MARGIN = 62;
const css = StyleSheet.create({
  cover: { backgroundColor: color.pine, color: color.white, padding: MARGIN, fontSize: 11 },
  page: {
    paddingTop: 84,
    paddingBottom: 76,
    paddingHorizontal: MARGIN,
    fontSize: 11,
    lineHeight: 1.5,
    color: color.ink,
  },
  running: {
    position: "absolute",
    left: MARGIN,
    right: MARGIN,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8.5,
    color: color.muted,
  },
  chapter: { fontSize: 25, fontWeight: 700, color: color.pine, lineHeight: 1.15 },
  group: { fontSize: 14, fontWeight: 700, color: color.pine, lineHeight: 1.3, marginBottom: 7 },
  start: { marginTop: 12, flexShrink: 0 },
  line: { flexDirection: "row", marginBottom: 9, flexShrink: 0 },
  ref: { width: 34, fontSize: 9, color: color.muted, paddingTop: 2.2 },
  name: { fontWeight: 700, fontSize: 10.5 },
  note: { fontSize: 9, color: color.muted, lineHeight: 1.45 },
  marker: { backgroundColor: color.highlight },
});

type Line = DocumentSection["lines"][number];

const Entry = ({ mark, size, children }: { mark: string; size: number; children: ReactNode }) => (
  <View style={css.line} wrap={size > LONG}>
    <Text style={css.ref}>{mark}</Text>
    <View style={{ flex: 1 }}>{children}</View>
  </View>
);

const Ours = ({ changed }: { changed: boolean }) => (
  <Text style={{ fontWeight: 400, fontSize: 9, color: color.muted }}>{`   ${mark(changed)}`}</Text>
);

const Requirement = ({ line, heading }: { line: Line; heading: string | null }) => {
  const { ref, asked, text, suggested, changed } = line;
  return (
    <Entry mark={ref} size={text.length}>
      {heading ? (
        <Text style={css.name}>
          <Words>{heading}</Words>
          {suggested ? <Ours changed={Boolean(changed)} /> : null}
        </Text>
      ) : null}
      {asked ? <Words style={css.note}>{asked}</Words> : null}
      <Words>{text}</Words>
    </Entry>
  );
};

/** What stands in a part, one element for each entry, so that pages can break between them. */
function entriesOf(group: BlueprintGroup, content: DocumentContent): ReactElement<EntryProps>[] {
  const { block, lines } = group;
  const above = headings(group);
  const entries: ReactElement<EntryProps>[] = lines.map((line, index) => (
    <Requirement key={line.id} line={line} heading={above[index]!} />
  ));
  if (block === "idea")
    entries.unshift(
      <View key="idea" style={{ marginBottom: 14 }} wrap={content.idea.length > LONG}>
        <Text style={{ fontSize: 13, lineHeight: 1.55 }}>
          <Words style={css.marker}>{content.idea}</Words>
        </Text>
        <Text style={[css.note, { marginTop: 4 }]}>Your idea, as you first wrote it.</Text>
      </View>,
    );
  if (block === "left_out")
    entries.push(
      ...content.leftOut.map(({ title, reason }, index) => (
        <Entry key={`out-${index}`} mark="–" size={(reason ?? "").length}>
          <Words style={css.name}>{title}</Words>
          <Words>{reason ?? "You said this doesn’t apply."}</Words>
        </Entry>
      )),
    );
  if (block === "open")
    entries.push(
      ...openIn(content).map(({ title, text, why }, index) => (
        <Entry key={`open-${index}`} mark="?" size={text.length}>
          <Words style={css.name}>{title}</Words>
          <Words>{text}</Words>
          {why ? <Text style={[css.note, { color: color.clay }]}>{why}</Text> : null}
        </Entry>
      )),
    );
  return entries;
}

type Parts = { title: string; before?: ReactNode; entries: ReactElement<EntryProps>[] };
type EntryProps = { size?: number; wrap?: boolean; line?: Line };

/**
 * A title shares a page with its first entry, unless that is too long for one. All of it
 * stands directly on the page: inside another box, the library squeezes what does not fit.
 */
function groupParts({ title, before, entries }: Parts): ReactNode[] {
  const [first, ...rest] = entries;
  const { size = 0, wrap = false, line } = first!.props;
  const together = !wrap && Math.max(size, line?.text.length ?? 0) <= LONG;
  return [
    <View key={title} wrap={false} minPresenceAhead={together ? undefined : 60} style={css.start}>
      {before}
      <Text style={css.group}>{title}</Text>
      {together ? first : null}
    </View>,
    ...(together ? [] : [first]),
    ...rest,
  ];
}

/** Where each chapter begins. Filled while the pages are laid out. */
export type Pages = Map<string, number>;

const Heading = ({
  id,
  number,
  title,
  pages,
}: {
  id: string;
  number: string;
  title: string;
  pages: Pages;
}) => (
  <View
    id={id}
    style={{ marginTop: 16, marginBottom: 20 }}
    {...{ bookmark: `${number} ${title}`.trim() }}
  >
    <View style={{ width: 34, height: 5, backgroundColor: color.highlight, marginBottom: 12 }} />
    <Text style={css.chapter}>{`${number}  ${title}`.trim()}</Text>
    <Text
      style={{ position: "absolute", fontSize: 1 }}
      render={({ pageNumber }) => {
        pages.set(id, pageNumber);
        return "";
      }}
    />
  </View>
);

export type BlueprintInput = {
  content: DocumentContent;
  blueprint: Blueprint;
  version: number;
  approvedAt: string;
};

export function BlueprintPdf({
  content,
  blueprint,
  version,
  approvedAt,
  pages,
  known,
}: BlueprintInput & { pages: Pages; known: Pages }) {
  const { name } = content;
  const { chapters, glance } = blueprint;
  const sources = sourcesOf(content, blueprint);
  const lines = chapters.flatMap(({ groups }) => groups.flatMap((group) => group.lines));
  const own = lines.filter((line) => line.own);
  const recommended = [...lines.map((line) => line.suggested), ...glance.map((one) => one.ours)];
  const back = sources.length + own.length > 0;
  const contents = [
    ...chapters.map(({ key, number, title }) => ({ id: `doc-${key}`, number, title })),
    ...(back ? [{ id: "doc-sources", number: "", title: "Where this comes from" }] : []),
  ];
  return (
    <Document {...about(`${name}: Product Blueprint`, approvedAt)}>
      <Page size="A4" style={[css.cover, { fontFamily: "Brand" }]}>
        <Logo />
        <View style={{ flexGrow: 1, justifyContent: "center" }}>
          <Text style={{ fontSize: 13, fontWeight: 700 }}>Product Blueprint</Text>
          <Title>{name}</Title>
        </View>
        <Facts
          facts={[
            // Short enough for one line.
            { label: "Building", value: content.building.replace(" people sign in to", "") },
            ...(content.company ? [{ label: "Prepared for", value: content.company }] : []),
            { label: "Version", value: String(version) },
            { label: "Approved by the client", value: longDate(approvedAt) },
          ]}
        />
      </Page>

      <Page size="A4" style={[css.page, { fontFamily: "Brand" }]}>
        <View style={[css.running, { top: 40 }]} fixed>
          <Words>{name.slice(0, 70)}</Words>
          <Text>Product Blueprint</Text>
        </View>
        {/* Counted from the top of A4. With "bottom" the library leaves it out. */}
        <View style={[css.running, { top: 792 }]} fixed>
          <Text>{`Version ${version}, ${longDate(approvedAt)}`}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>

        {glance.length > 0 ? (
          <View style={{ marginBottom: 26 }}>
            <Text style={[css.chapter, { marginBottom: 18 }]}>At a glance</Text>
            {glance.map(({ title, text, ours: whose }) => (
              <View key={title} style={{ marginBottom: 13 }} wrap={text.length > LONG}>
                <Text style={{ fontWeight: 700, color: color.pine }}>
                  {title}
                  {whose ? <Ours changed={whose === "changed"} /> : null}
                </Text>
                <Words style={{ fontSize: 12.5 }}>{text}</Words>
              </View>
            ))}
          </View>
        ) : null}
        <View wrap={false}>
          <Text style={[css.group, { marginBottom: 6 }]}>In this blueprint</Text>
          {contents.map(({ id, number, title }) => (
            <Link key={id} src={`#${id}`} style={{ color: color.ink, textDecoration: "none" }}>
              <View
                style={{
                  flexDirection: "row",
                  borderTopWidth: 0.5,
                  borderTopColor: color.rule,
                  paddingVertical: 5,
                }}
              >
                <Text style={{ width: 34, color: color.muted }}>{number}</Text>
                <Text style={{ flex: 1 }}>{title}</Text>
                <Text>{String(known.get(id) ?? "")}</Text>
              </View>
            </Link>
          ))}
          <Text style={[css.note, { marginTop: 14 }]}>
            {`You confirmed everything here.${
              recommended.some(Boolean)
                ? " “Recommended” marks what we proposed and you accepted."
                : ""
            }${content.open.length > 0 ? " What is still open stands at the end, and is not a requirement." : ""}`}
          </Text>
        </View>

        <View break />
        {chapters.flatMap(({ key, number, title, groups }) =>
          groups.flatMap((group, at) =>
            groupParts({
              title: group.title,
              entries: entriesOf(group, content),
              before:
                at === 0 ? (
                  <Heading id={`doc-${key}`} number={number} title={title} pages={pages} />
                ) : undefined,
            }),
          ),
        )}

        {back ? (
          <View break>
            <Heading id="doc-sources" number="" title="Where this comes from" pages={pages} />
            <Text style={{ marginBottom: 16 }}>
              Your answers in full, with the numbers of the points that rest on each.
            </Text>
            {sources.map(({ number, question, chosen, text, supports }) => (
              <View
                key={number}
                style={{ marginBottom: 13, fontSize: 9.5 }}
                wrap={question.length + text.length > LONG}
              >
                <Words style={{ fontWeight: 700 }}>{question}</Words>
                {chosen.length > 0 ? <Words>{`You chose: ${chosen.join("; ")}`}</Words> : null}
                {text ? <Words>{`You wrote: ${text}`}</Words> : null}
                <Text style={{ color: color.muted }}>{`Behind ${supports.join(", ")}`}</Text>
              </View>
            ))}
            {own.length > 0 ? (
              <Text style={{ marginBottom: 13, fontSize: 9.5 }}>
                {`You wrote these yourself when you checked our understanding: ${own.map(({ ref }) => ref).join(", ")}.`}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Page>
    </Document>
  );
}
