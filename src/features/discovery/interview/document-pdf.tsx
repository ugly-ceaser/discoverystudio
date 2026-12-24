import "server-only";

import {
  Document,
  Link,
  Page,
  Path,
  renderToBuffer,
  StyleSheet,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { Children, isValidElement, type ReactNode } from "react";
import { longDate } from "@/lib/date";
import { canPrint, fontFor, plainEmoji } from "@/server/pdf/fonts";
import {
  contentsOf,
  factsOf,
  openReasons,
  sectionsIn,
  type DocumentContent,
  type DocumentSection,
} from "./document";

/** The approved PRD as a branded PDF. The same version always gives the same words. */

const color = {
  pine: "#0f3d3e",
  ink: "#17211f",
  muted: "#53625f",
  rule: "#cbd8d5",
  highlight: "#ffd23f",
  clay: "#a8482c",
  white: "#ffffff",
};

const css = StyleSheet.create({
  cover: { backgroundColor: color.pine, color: color.white, padding: 56, fontSize: 11 },
  page: {
    paddingTop: 56,
    paddingBottom: 64,
    paddingHorizontal: 52,
    fontSize: 10,
    lineHeight: 1.45,
    color: color.ink,
  },
  heading: { fontSize: 19, fontWeight: 700, color: color.pine, lineHeight: 1.2 },
  section: { borderTopWidth: 1.5, borderTopColor: color.pine, paddingTop: 12, marginBottom: 8 },
  row: {
    flexDirection: "row",
    gap: 20,
    borderTopWidth: 0.5,
    borderTopColor: color.rule,
    paddingVertical: 9,
  },
  main: { flex: 3 },
  side: { flex: 2, fontSize: 8.5 },
  small: { fontSize: 8.5, color: color.muted },
  number: { fontSize: 8.5, color: color.muted, width: 32 },
  strong: { fontWeight: 700, fontSize: 10.5 },
  marker: { backgroundColor: color.highlight },
  footer: {
    position: "absolute",
    // Counted from the top of A4. With "bottom" the library leaves the footer out.
    top: 800,
    left: 52,
    right: 52,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: color.muted,
  },
});

type Style = ReturnType<typeof StyleSheet.create>[string];

/** Text that a person wrote. It picks a font that can write all of it. */
const Words = ({ children, style = {} }: { style?: Style; children: string }) => (
  <Text style={[{ fontFamily: fontFor(children) }, style]}>{plainEmoji(children)}</Text>
);

type Quotes = DocumentContent["open"][number]["quotes"];
const Source = ({ quotes, linked = true }: { quotes: Quotes; linked?: boolean }) =>
  quotes.map(({ written, quote, answer }, index) => (
    <Text key={index} style={{ marginBottom: 3 }}>
      <Text style={{ color: color.muted }}>{written ? "Client wrote: " : "Client chose: "}</Text>
      <Words style={written ? css.marker : {}}>{quote}</Words>
      {answer && linked ? (
        <Text>
          {"  "}
          <Link
            src={`#answer-${answer}`}
            style={{ color: color.pine }}
          >{`Answer\u00a0${answer}`}</Link>
        </Text>
      ) : null}
    </Text>
  ));

/** Entries with more letters than this may be split over two pages. */
const LONG = 1_200;

/** One entry. It stays on one page, unless it is too long for that. */
const Row = ({ size, children, id }: { size: number; children: ReactNode; id?: string }) => (
  <View id={id} style={css.row} wrap={size > LONG}>
    {children}
  </View>
);
const lengthOf = (text: string, quotes: Quotes = []) =>
  text.length + quotes.reduce((sum, { quote }) => sum + quote.length, 0);

type SectionProps = {
  id: string;
  title: string;
  /** The part that begins here. */
  opens: string | null;
  intro?: string;
  children: ReactNode;
};

/** A titled part. Its title always shares a page with its first entry. */
function Section({ id, title, opens, intro, children }: SectionProps) {
  const [first, ...rest] = Children.toArray(children);
  const size = isValidElement<{ size?: number }>(first) ? (first.props.size ?? 0) : 0;
  return (
    <View style={{ marginBottom: 22 }}>
      <View wrap={size > LONG}>
        {opens ? (
          <Text style={[css.small, { fontWeight: 700, marginTop: 10, marginBottom: 8 }]}>
            {opens}
          </Text>
        ) : null}
        <View id={id} style={css.section} wrap={false} {...{ bookmark: title }}>
          <Text style={css.heading}>{title}</Text>
        </View>
        {intro ? <Text style={{ marginBottom: 8 }}>{intro}</Text> : null}
        {first}
      </View>
      {rest}
    </View>
  );
}

/** The entries of what the app itself puts into a section, for `Section` to keep together. */
function blockRows(
  block: DocumentSection["block"],
  content: DocumentContent,
  version: number,
  approvedAt: string,
) {
  const { idea, open, leftOut, answers, history = [], omitted = [] } = content;
  switch (block) {
    case "information":
      return [
        ...[...history, { version, approvedAt }].map((one) => (
          <Text
            key={one.version}
          >{`Version ${one.version}, approved ${longDate(one.approvedAt)}`}</Text>
        )),
        ...(omitted.length > 0
          ? [
              <Text key="omitted" style={{ marginTop: 8 }}>
                {`Section numbers are the same in every document. These have nothing to say about this product, so they are left out: ${omitted.join("; ")}.`}
              </Text>,
            ]
          : []),
      ];
    case "contents":
      return contentsOf(content).map(({ id, title, opens }) => (
        <View key={id} wrap={false}>
          {opens ? <Text style={[css.small, { marginTop: 7 }]}>{opens}</Text> : null}
          <Link
            src={`#${id}`}
            style={{ color: color.ink, textDecoration: "none", paddingVertical: 1 }}
          >
            {title}
          </Link>
        </View>
      ));
    case "idea":
      return [
        <Text key="idea" style={{ fontSize: 11.5, marginBottom: 10 }}>
          <Words style={css.marker}>{idea}</Words>
        </Text>,
      ];
    case "open":
      return open.map(({ topic, about, why, detail, quotes }, index) => (
        <Row key={`open-${index}`} size={lengthOf(detail ?? "", quotes)}>
          <View style={css.main}>
            <Text style={css.small}>{topic}</Text>
            <Words style={css.strong}>{about}</Words>
            {detail ? <Words>{detail}</Words> : null}
          </View>
          <View style={css.side}>
            <Text style={{ color: color.clay, fontWeight: 700, marginBottom: 2 }}>
              {openReasons[why]}
            </Text>
            <Source quotes={quotes} />
          </View>
        </Row>
      ));
    case "left_out":
      return leftOut.map(({ title, reason, quotes }) => (
        <Row key={title} size={lengthOf(reason ?? "", quotes)}>
          <View style={css.main}>
            <Text style={css.strong}>{title}</Text>
            <Words>{reason ?? "The client said this doesn’t apply."}</Words>
          </View>
          <View style={css.side}>
            <Source quotes={quotes} linked={false} />
          </View>
        </Row>
      ));
    case "answers":
      return answers.map(({ number, question, chosen, text }) => (
        <Row key={number} id={`answer-${number}`} size={lengthOf(question + text)}>
          <Text style={css.number}>{String(number)}</Text>
          <View style={{ flex: 1 }}>
            <Words style={css.strong}>{question}</Words>
            {chosen.length > 0 ? <Words>{`Chose: ${chosen.join("; ")}`}</Words> : null}
            {text ? <Words>{text}</Words> : null}
          </View>
        </Row>
      ));
    default:
      return [];
  }
}
const intros: Partial<Record<NonNullable<DocumentSection["block"]>, string>> = {
  open: "These are not requirements. They need an answer before or during the build.",
  answers: "The client’s answers in full, for every answer the requirements rest on.",
};

const LineRow = ({ line, size }: { line: DocumentSection["lines"][number]; size: number }) => {
  const { ref, about, text, asked, own, quotes, suggested, changed, means, from } = line;
  return (
    <Row size={size}>
      <Text style={css.number}>{ref}</Text>
      <View style={css.main}>
        <Words style={css.small}>{about}</Words>
        {asked ? <Words>{asked}</Words> : null}
        <Words style={css.strong}>{text}</Words>
      </View>
      <View style={[css.side, { paddingTop: 12 }]}>
        {suggested ? (
          <>
            <Text style={{ color: color.clay, fontWeight: 700 }}>
              {`Suggested by us, ${changed ? "reworded and accepted" : "accepted"} by the client`}
            </Text>
            {means ? <Words style={{ marginTop: 2 }}>{means}</Words> : null}
            {from && from.length > 0 ? (
              <Text style={[css.small, { marginTop: 2 }]}>{`Follows from ${from.join(", ")}`}</Text>
            ) : null}
          </>
        ) : own ? (
          <Text style={css.small}>Written by the client in the review.</Text>
        ) : (
          <Source quotes={quotes} />
        )}
      </View>
    </Row>
  );
};

function PdfDocument({ content, version, approvedAt }: Input) {
  const { name } = content;
  return (
    <Document
      title={`${name}: product requirements document`}
      author="Discovery Studio"
      creator="Discovery Studio"
      producer="Discovery Studio"
      language="en"
      creationDate={new Date(approvedAt)}
      modificationDate={new Date(approvedAt)}
      pageMode="useOutlines"
    >
      <Page size="A4" style={[css.cover, { fontFamily: "Brand" }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
          <Svg viewBox="0 0 64 64" style={{ width: 30, height: 30 }}>
            <Path fill={color.white} d="M8 4h24a24 24 0 0 1 0 48L20 62V52H8z" />
            <Path fill={color.highlight} d="M19 23h23v10H19z" />
          </Svg>
          <Text style={{ fontSize: 17, fontWeight: 700 }}>discovery studio</Text>
        </View>
        <View style={{ flexGrow: 1, justifyContent: "center" }}>
          <Text style={{ fontSize: 13, fontWeight: 700 }}>Product requirements document</Text>
          <Words
            style={{
              fontSize: name.length > 40 ? 30 : 46,
              fontWeight: 700,
              lineHeight: 1.1,
              marginTop: 10,
            }}
          >
            {name}
          </Words>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 24 }}>
          {[
            ...factsOf(content, version),
            { label: "Approved by the client", value: longDate(approvedAt) },
          ].map(({ label, value }) => (
            <View key={label} style={{ width: 140 }}>
              <Text style={{ fontSize: 9 }}>{label}</Text>
              <Words style={{ fontWeight: 700, marginTop: 2 }}>{value}</Words>
            </View>
          ))}
        </View>
      </Page>

      <Page size="A4" style={[css.page, { fontFamily: "Brand" }]}>
        <View style={css.footer} fixed>
          <Words style={{ maxWidth: 380 }}>{`${name.slice(0, 70)}, version ${version}`}</Words>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>

        {content.format === 1 ? (
          <View style={{ marginBottom: 26 }}>
            <Text style={[css.heading, { marginBottom: 8 }]}>In this document</Text>
            {blockRows("contents", content, version, approvedAt)}
          </View>
        ) : null}
        <Text style={[css.small, { marginBottom: 18, maxWidth: 420 }]}>
          Every requirement was approved by the client, in exactly these words. Beside it is what it
          rests on. Yellow marks words the client wrote themselves.
          {content.format === 2
            ? " What we suggested is marked, and is here only because the client accepted it."
            : ""}
        </Text>

        {sectionsIn(content).map(({ id, heading, opens, lines, block, undecided }) => (
          <Section
            key={id}
            id={id}
            title={heading}
            opens={opens}
            intro={
              (block && intros[block]) ??
              (undecided ? "Still to be decided. See the unresolved questions." : undefined)
            }
          >
            {[
              ...blockRows(block, content, version, approvedAt),
              ...lines.map((line) => (
                <LineRow
                  key={line.id}
                  line={line}
                  size={lengthOf(line.text + (line.means ?? ""), line.quotes)}
                />
              )),
            ]}
          </Section>
        ))}
      </Page>
    </Document>
  );
}

type Input = { content: DocumentContent; version: number; approvedAt: string };

/** False when it has letters that our fonts cannot write, such as Arabic or Chinese. */
export const canMakePdf = (content: DocumentContent) => canPrint(JSON.stringify(content));

export const makePdf = (input: Input) => {
  if (!canMakePdf(input.content)) throw new Error("The fonts cannot write this document");
  return renderToBuffer(<PdfDocument {...input} />);
};

/** "lagos-smile-bookings-prd-v1.pdf" */
export function pdfName({ content, version }: Pick<Input, "content" | "version">) {
  const name = content.name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `${name || "product"}-prd-v${version}.pdf`;
}
