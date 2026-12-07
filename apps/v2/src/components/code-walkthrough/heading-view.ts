import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";

const technologies = {
  typescript: { label: "TypeScript", icon: "/walkthrough/typescript.svg" },
  effect: { label: "Effect", icon: "/walkthrough/effect.svg" },
};

export function headingView<Msg>(h: Html.H<Msg>, frame: Pick<Frame, "title" | "technology">) {
  if (frame.technology === undefined) {
    return h.h2.children(frame.title);
  }
  const technology = technologies[frame.technology];
  return h.h2
    .class("walkthrough-heading")
    .attr("aria-label", `${technology.label} ${frame.title}`)
    .children(
      h.img
        .class("walkthrough-heading-icon")
        .attr("src", technology.icon)
        .attr("alt", technology.label)
        .attr("width", "32")
        .attr("height", "32"),
      h.span.children(frame.title),
    );
}
