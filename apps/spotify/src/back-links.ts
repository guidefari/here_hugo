import { Option, Schema } from "effect";

const Entry = Schema.Struct({ depth: Schema.Int });
const decodeEntry = Schema.decodeUnknownOption(Entry);

export function watchBackLinks(view: Window) {
  let depth = 0;
  const track = (next: number) => {
    const known = decodeEntry(view.history.state);
    if (Option.isSome(known)) {
      depth = known.value.depth;
      return;
    }
    depth = next;
    view.history.replaceState({ depth }, "");
  };
  const moved = () => track(depth + 1);
  const clicked = (event: MouseEvent) => {
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (depth === 0 || event.defaultPrevented || event.button !== 0 || modified) {
      return;
    }
    const target = event.target;
    if (
      target !== null &&
      "matches" in target &&
      typeof target.matches === "function" &&
      target.matches("a[data-back]")
    ) {
      event.preventDefault();
      view.history.back();
    }
  };
  track(0);
  view.addEventListener("hashchange", moved);
  view.document.addEventListener("click", clicked);
  return () => {
    view.removeEventListener("hashchange", moved);
    view.document.removeEventListener("click", clicked);
  };
}
