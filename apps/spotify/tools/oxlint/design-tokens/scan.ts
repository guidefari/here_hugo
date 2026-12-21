export type Finding = {
  readonly line: number;
  readonly property: string;
  readonly value: string;
  readonly kind: string;
};

const spacing =
  /^(?:margin|padding|gap|row-gap|column-gap|inset|top|right|bottom|left|scroll-padding|scroll-margin)(?:-[a-z-]+)?$/;
const lengths = /(?<![\w.#-])\d*\.?\d+(?:px|rem|em)\b/;
const colours = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|lab|lch)\(/i;
const strip = (value: string) => value.replaceAll(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "");

export function kindOf(property: string, value: string): string | null {
  const bare = strip(value);
  if (/^border(?:-[a-z]+)*-radius$/.test(property) && /\d/.test(bare.replaceAll(/\b0\b/g, ""))) {
    return "radius";
  }
  if (spacing.test(property) && lengths.test(bare)) {
    return "spacing";
  }
  if ((property === "font-size" || property === "font") && lengths.test(bare)) {
    return "font size";
  }
  if (property !== "mask-image" && !property.startsWith("--") && colours.test(bare)) {
    return "colour";
  }
  return null;
}

export function declarationsOf(css: string) {
  const text = css.replaceAll(/\/\*[\s\S]*?\*\//g, (comment) => comment.replaceAll(/[^\n]/g, " "));
  return [...text.matchAll(/(^|[;{\s])(-{0,2}[a-z][-a-z0-9]*)\s*:\s*([^;{}]+);/gi)].map(
    (match) => ({
      line: text.slice(0, match.index + (match[1] ?? "").length).split("\n").length,
      property: (match[2] ?? "").toLowerCase(),
      value: (match[3] ?? "").trim(),
    }),
  );
}

export function scanStylesheet(css: string): ReadonlyArray<Finding> {
  return declarationsOf(css).flatMap((declaration) => {
    const kind = kindOf(declaration.property, declaration.value);
    return kind ? [{ ...declaration, kind }] : [];
  });
}
