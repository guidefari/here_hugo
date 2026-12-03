import type { Html } from "effect/ui/html";
import { TOOLTIP_ID } from "./code-view";
import type { HoverMessages } from "./code-view";

interface ProseReference {
  readonly text: string;
  readonly key: string;
}

interface ProsePart {
  readonly text: string;
  readonly key?: string;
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
    parts.push({ text: reference.text, key: reference.key });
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
  return tokenizeProse(text, references).map((part, index) => {
    if (part.key === undefined) {
      return part.text;
    }
    const key = `prose:${encodeURIComponent(part.key)}:${encodeURIComponent(scope)}:${index}`;
    const active = hover.active === key;
    return h.button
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
  });
}
