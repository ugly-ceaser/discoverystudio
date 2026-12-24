import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Font } from "@react-pdf/renderer";
import { create, type Font as FontFile } from "fontkit";

// next.config.ts adds this folder to the routes that need it.
const file = (name: string) => join(process.cwd(), "src/assets/fonts", `${name}.ttf`);

const FAMILIES = {
  Brand: ["SchibstedGrotesk-Regular", "SchibstedGrotesk-Bold"],
  Noto: ["NotoSans-Regular", "NotoSans-Bold"],
  Symbols: ["NotoSansSymbols2-Regular"],
  Emoji: ["NotoEmoji-Regular"],
};

let loaded: Record<keyof typeof FAMILIES, FontFile> | null = null;
function fonts() {
  if (loaded) return loaded;
  for (const [family, [regular, bold]] of Object.entries(FAMILIES)) {
    Font.register({
      family,
      fonts: [
        { src: file(regular!), fontWeight: 400 },
        { src: file(bold ?? regular!), fontWeight: 700 },
      ],
    });
  }
  // Words stay whole. Only something as long as a web address is cut, so that it fits.
  // No hyphen is ever added: it would change what the client wrote.
  Font.registerHyphenationCallback((word) =>
    (word.length > 32 ? (word.match(/.{1,16}/gsu) ?? [word]) : [word]).map((string) => ({
      string,
      hyphen: null,
    })),
  );
  const open = (name: string) => create(readFileSync(file(name))) as FontFile;
  return (loaded = {
    Brand: open(FAMILIES.Brand[0]!),
    Noto: open(FAMILIES.Noto[0]!),
    Symbols: open(FAMILIES.Symbols[0]!),
    Emoji: open(FAMILIES.Emoji[0]!),
  });
}

/** Characters that have no shape of their own: spaces, joiners and variation marks. */
const INVISIBLE = /[\s\p{Cc}\p{Cf}\p{Zs}\u{FE00}-\u{FE0F}]/u;
const has = (font: FontFile, char: string) => font.hasGlyphForCodePoint(char.codePointAt(0)!);

/**
 * The font for one piece of text. A text that the brand font cannot write in full uses
 * the next one for all of it, so letters never mix within a word.
 */
export function fontFor(text: string): string[] {
  const { Brand } = fonts();
  return [...text].every((char) => INVISIBLE.test(char) || has(Brand, char))
    ? ["Brand"]
    : ["Noto", "Brand", "Symbols", "Emoji"];
}

/** Our emoji are drawn in one colour, where a skin tone would print as a separate box. */
export const plainEmoji = (text: string) => text.replace(/[\u{1F3FB}-\u{1F3FF}]/gu, "");

/** Whether we can write every character. A PDF with empty boxes must never be sold. */
export function canPrint(text: string) {
  const all = Object.values(fonts());
  return [...new Set(text)].every((char) => INVISIBLE.test(char) || all.some((f) => has(f, char)));
}
