import type { HtmlBuilder } from "../ui-types";
import type { Message } from "../app";
import type { Module } from "./curriculum";
import { buildsOn, helpfulFirst, moduleHref, moduleNumber } from "./map";

const sides = { left: { from: 31, to: 38 }, right: { from: 62, to: 69 } };

export function connectionsView(module: Module, h: HtmlBuilder<Message>) {
  const before = helpfulFirst(module);
  const after = buildsOn(module);
  const rows = Math.max(before.length, after.length, 1);
  const middle = rows / 2;
  const centre = (count: number, index: number) => (rows - count) / 2 + index + 0.5;
  const curves = [
    ...before.map((entry, index) => {
      const y = centre(before.length, index);
      const { from, to } = sides.left;
      return { key: `before-${entry.id}`, d: `M${from} ${y} C${from + 3.5} ${y} ${to - 3.5} ${middle} ${to} ${middle}`, cls: "is-before" };
    }),
    ...after.map((entry, index) => {
      const y = centre(after.length, index);
      const { from, to } = sides.right;
      return { key: `after-${entry.id}`, d: `M${from} ${middle} C${from + 3.5} ${middle} ${to - 3.5} ${y} ${to} ${y}`, cls: "is-after" };
    }),
  ];
  return h.figure.class("fm-graph").attr("aria-labelledby", "fm-graph-caption").children(
    h.div.class("fm-graph-heads").attr("aria-hidden", "true").children(
      h.span.children("Helps first"), h.span.children("This module"), h.span.children("Builds on it"),
    ),
    h.div.class("fm-graph-body").style({ "--rows": String(rows) }).children(
      h.svg.class("fm-graph-lines").attr("viewBox", `0 0 100 ${rows}`).attr("preserveAspectRatio", "none").attr("aria-hidden", "true").children(
        curves.map((curve) => h.path.key(curve.key).attr("d", curve.d).attr("class", curve.cls).attr("vector-effect", "non-scaling-stroke")),
      ),
      columnView("Helps first", "is-before", before, "A starting point", h),
      h.div.class("fm-graph-column is-self").children(
        h.span.class("fm-graph-node is-self").children(
          h.span.class("fm-graph-number").children(moduleNumber(module)), " ", h.span.children(module.short),
        ),
      ),
      columnView("Builds on it", "is-after", after, "Nothing names it yet", h),
    ),
    h.figcaption.attr("id", "fm-graph-caption").children(
      `${before.length} ${before.length === 1 ? "module helps" : "modules help"} first; ${after.length} ${after.length === 1 ? "builds" : "build"} on ${module.short}. Preparation, not a gate.`,
    ),
  );
}

function columnView(label: string, cls: string, entries: ReadonlyArray<Module>, empty: string, h: HtmlBuilder<Message>) {
  return h.ul.class(`fm-graph-column ${cls}`).attr("aria-label", label).children(
    entries.length === 0
      ? h.li.class("fm-graph-node is-empty").children(empty)
      : entries.map((entry) => h.li.key(entry.id).children(
        h.a.attr("href", moduleHref(entry)).class(`fm-graph-node ${cls}`).children(
          h.span.class("fm-graph-number").children(moduleNumber(entry)), " ", h.span.children(entry.short),
        ),
      )),
  );
}
