import type { Html } from "effect/ui/html";
import { TOOLTIP_ID } from "./code-view";
import type { HoverMessages } from "./code-view";
import { externalLinkAttrs } from "./external-link";

interface ProseReference {
  readonly text: string;
  readonly key?: string;
  readonly href?: string;
}

interface ProsePart {
  readonly text: string;
  readonly key?: string;
  readonly href?: string;
}

const identifierEnd = /[$\p{ID_Continue}\u200c\u200d]$/u;
const identifierStart = /^[$\p{ID_Continue}\u200c\u200d]/u;

export function tokenizeProse(
  text: string,
  references: ReadonlyArray<ProseReference>,
): ReadonlyArray<ProsePart> {
  const ordered = references
    .filter((reference) => reference.text.length > 0)
    .toSorted((left, right) => right.text.length - left.text.length);
  const parts: Array<ProsePart> = [];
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
  references: ReadonlyArray<ProseReference>,
  hover: HoverMessages<Msg>,
  scope: string,
) {
  const segments = text.split(/(`[^`\n]+`)/u);
  return segments.map((segment, index) => {
    const inline = segment.startsWith("`") && segment.endsWith("`") && segment.length > 2;
    const content = inline ? segment.slice(1, -1) : segment;
    const segmentScope = segments.length === 1 ? scope : `${scope}:${index}`;
    const parts = symbolProseView(h, content, references, hover, segmentScope);
    if (inline) {
      return h.code.class("walkthrough-inline-code").children(...parts);
    }
    return h.span.children(...parts);
  });
}

function symbolProseView<Msg>(
  h: Html.H<Msg>,
  text: string,
  references: ReadonlyArray<ProseReference>,
  hover: HoverMessages<Msg>,
  scope: string,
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
          ? "walkthrough-hover walkthrough-prose-hover is-active"
          : "walkthrough-hover walkthrough-prose-hover",
      )
      .attr("type", "button")
      .attr("data-hover-key", key)
      .attr("aria-label", `Type info for ${part.text}`)
      .attr("aria-describedby", active ? TOOLTIP_ID : undefined)
      .on("pointerenter", ({ pointerType }) =>
        pointerType === "mouse" ? hover.show(key) : undefined,
      )
      .on("pointerleave", ({ pointerType }) =>
        pointerType === "mouse" ? hover.hide(key) : undefined,
      )
      .on("focus", hover.show(key))
      .on("click", hover.show(key))
      .children(part.text);
    const punctuation = trailing(index);
    return punctuation === ""
      ? button
      : h.span.key(`${key}:glue`).class("walkthrough-prose-glue").children(button, punctuation);
  });
}
