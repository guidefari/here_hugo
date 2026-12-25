import type { Html } from "effect/ui/html";
import type { Line, ProseReference } from "./schema";

export interface HoverMessages<Msg> {
  readonly active: string | null;
  readonly show: (key: string) => Msg;
  readonly hide?: (key: string) => Msg;
  readonly pin?: (key: string) => Msg;
}

export interface ProseTokenRef {
  readonly text: string;
  readonly key?: string;
  readonly href?: string;
}

export interface ProseViewClasses {
  readonly inlineCode: string;
  readonly hover: string;
  readonly proseHover: string;
  readonly active: string;
  readonly glue: string;
  readonly tooltipId: string;
}

const defaultClasses: ProseViewClasses = {
  inlineCode: "walkthrough-inline-code",
  hover: "walkthrough-hover",
  proseHover: "walkthrough-prose-hover",
  active: "is-active",
  glue: "walkthrough-prose-glue",
  tooltipId: "walkthrough-type-tooltip",
};

const identifierEnd = /[$\p{ID_Continue}\u200c\u200d]$/u;
const identifierStart = /^[$\p{ID_Continue}\u200c\u200d]/u;

export function isExternalHref(href: string) {
  return /^https?:\/\//iu.test(href);
}

export function externalLinkAttrs(href: string) {
  const external = isExternalHref(href);
  return {
    target: external ? "_blank" : undefined,
    rel: external ? "noopener noreferrer" : undefined,
  };
}

export function normalizeHoverKey(key: string | null): string | undefined {
  if (key === null) {
    return undefined;
  }
  if (!key.startsWith("prose:")) {
    return key;
  }
  const parts = key.split(":");
  const [, encodedKey, encodedScope, index] = parts;
  if (
    parts.length !== 4 ||
    !encodedKey ||
    !encodedScope ||
    index === undefined ||
    !/^(0|[1-9]\d*)$/.test(index) ||
    !Number.isSafeInteger(Number(index))
  ) {
    return undefined;
  }
  try {
    const codeKey = decodeURIComponent(encodedKey);
    const scope = decodeURIComponent(encodedScope);
    return codeKey.length > 0 && scope.length > 0 ? codeKey : undefined;
  } catch {
    return undefined;
  }
}

export function hoverText(
  frame: {
    readonly lines: ReadonlyArray<Line>;
    readonly references?: ReadonlyArray<ProseReference> | undefined;
  },
  key: string | null,
): string | undefined {
  const codeKey = normalizeHoverKey(key);
  if (codeKey === undefined) {
    return undefined;
  }
  if (key?.startsWith("prose:")) {
    const note = frame.references?.find(
      (reference) => reference.key === codeKey && reference.note !== undefined,
    )?.note;
    if (note !== undefined) {
      return note;
    }
  }
  for (const line of frame.lines) {
    for (const [index, token] of line.tokens.entries()) {
      if (`${line.id}:${index}` === codeKey) {
        return token.hover;
      }
    }
  }
  return undefined;
}

export function tokenizeProse(
  text: string,
  references: ReadonlyArray<ProseTokenRef>,
): ReadonlyArray<ProseTokenRef> {
  const ordered = references
    .filter((reference) => reference.text.length > 0)
    .sort((left, right) => right.text.length - left.text.length);
  const parts: Array<ProseTokenRef> = [];
  let start = 0;
  let position = 0;
  while (position < text.length) {
    const reference = ordered.find(
      (entry) =>
        text.startsWith(entry.text, position) &&
        !identifierEnd.test(text.slice(0, position)) &&
        !identifierStart.test(text.slice(position + entry.text.length)),
    );
    if (!reference) {
      position++;
      continue;
    }
    if (position > start) {
      parts.push({ text: text.slice(start, position) });
    }
    parts.push({ ...reference });
    position += reference.text.length;
    start = position;
  }
  if (start < text.length) {
    parts.push({ text: text.slice(start) });
  }
  return parts;
}

export function proseView<Msg>(
  h: Html.H<Msg>,
  text: string,
  references: ReadonlyArray<ProseTokenRef>,
  hover: HoverMessages<Msg>,
  scope: string,
  classes: ProseViewClasses = defaultClasses,
) {
  const segments = text.split(/(`[^`\n]+`)/u);
  return segments.map((segment, index) => {
    const inline = segment.startsWith("`") && segment.endsWith("`") && segment.length > 2;
    const content = inline ? segment.slice(1, -1) : segment;
    const segmentScope = segments.length === 1 ? scope : `${scope}:${index}`;
    const parts = symbolProseView(h, content, references, hover, segmentScope, classes);
    if (inline) {
      return h.code.class(classes.inlineCode).children(...parts);
    }
    return h.span.children(...parts);
  });
}

function symbolProseView<Msg>(
  h: Html.H<Msg>,
  text: string,
  references: ReadonlyArray<ProseTokenRef>,
  hover: HoverMessages<Msg>,
  scope: string,
  classes: ProseViewClasses,
) {
  const parts = tokenizeProse(text, references);
  const glue = /^[.,;:!?)]+/u;
  const trailing = (index: number) => {
    const next = parts[index + 1];
    return next && next.key === undefined && next.href === undefined
      ? (glue.exec(next.text)?.[0] ?? "")
      : "";
  };
  return parts.map((part, index) => {
    if (part.href !== undefined) {
      const { target, rel } = externalLinkAttrs(part.href);
      return h.a
        .attr("href", part.href)
        .attr("target", target)
        .attr("rel", rel)
        .children(part.text);
    }
    if (part.key === undefined) {
      return parts[index - 1]?.key === undefined ? part.text : part.text.replace(glue, "");
    }
    const key = `prose:${encodeURIComponent(part.key)}:${encodeURIComponent(scope)}:${index}`;
    const active = hover.active === key;
    const button = h.button
      .key(key)
      .class(
        active
          ? `${classes.hover} ${classes.proseHover} ${classes.active}`
          : `${classes.hover} ${classes.proseHover}`,
      )
      .attr("type", "button")
      .attr("data-hover-key", key)
      .attr("aria-label", `Type info for ${part.text}`)
      .attr("aria-describedby", active ? classes.tooltipId : undefined)
      .on("pointerenter", ({ pointerType }) =>
        pointerType === "mouse" ? hover.show(key) : undefined,
      )
      .on("pointerleave", ({ pointerType }) =>
        pointerType === "mouse" && hover.hide !== undefined ? hover.hide(key) : undefined,
      )
      .on("focus", hover.show(key))
      .on("click", (hover.pin ?? hover.show)(key))
      .children(part.text);
    const punctuation = trailing(index);
    return punctuation === ""
      ? button
      : h.span.key(`${key}:glue`).class(classes.glue).children(button, punctuation);
  });
}
