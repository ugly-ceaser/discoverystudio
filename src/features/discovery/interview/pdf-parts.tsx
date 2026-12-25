import "server-only";

import { Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { fontFor, plainEmoji } from "@/server/pdf/fonts";

/** What every PDF we make has in common. */

export const color = {
  pine: "#0f3d3e",
  ink: "#17211f",
  muted: "#53625f",
  rule: "#cbd8d5",
  highlight: "#ffd23f",
  clay: "#a8482c",
  white: "#ffffff",
};

export type Style = ReturnType<typeof StyleSheet.create>[string];

/** Text that a person wrote. It picks a font that can write all of it. */
export const Words = ({ children, style = {} }: { style?: Style; children: string }) => (
  <Text style={[{ fontFamily: fontFor(children) }, style]}>{plainEmoji(children)}</Text>
);

/** Entries with more letters than this may be split over two pages. */
export const LONG = 1_200;

export const Logo = () => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
    <Svg viewBox="0 0 64 64" style={{ width: 30, height: 30 }}>
      <Path fill={color.white} d="M8 4h24a24 24 0 0 1 0 48L20 62V52H8z" />
      <Path fill={color.highlight} d="M19 23h23v10H19z" />
    </Svg>
    <Text style={{ fontSize: 17, fontWeight: 700 }}>discovery studio</Text>
  </View>
);

/** A name as large as its length allows. */
export const Title = ({ children }: { children: string }) => (
  <Words
    style={{
      fontSize: children.length > 40 ? 30 : 46,
      fontWeight: 700,
      lineHeight: 1.1,
      marginTop: 10,
    }}
  >
    {children}
  </Words>
);

export const Facts = ({ facts }: { facts: { label: string; value: string }[] }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 24 }}>
    {facts.map(({ label, value }) => (
      <View key={label} style={{ width: 140 }}>
        <Text style={{ fontSize: 9 }}>{label}</Text>
        <Words style={{ fontWeight: 700, marginTop: 2 }}>{value}</Words>
      </View>
    ))}
  </View>
);

/** The same version always gives the same file. */
export const about = (title: string, approvedAt: string) => ({
  title,
  author: "Discovery Studio",
  creator: "Discovery Studio",
  producer: "Discovery Studio",
  language: "en",
  creationDate: new Date(approvedAt),
  modificationDate: new Date(approvedAt),
  pageMode: "useOutlines" as const,
});
