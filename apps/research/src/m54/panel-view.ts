import type { HtmlBuilder } from "../ui-types";
import { meanPistonSpeed, variantList } from "./engine";
import type { Variant, VariantId } from "./engine";
import { engineHref, nextChapters, partHref, parts } from "./parts";
import type { EngineSelection, Evidence, Note, Part, PartId, Tool } from "./parts";
import { sources } from "./sources";
import type { SourceId } from "./sources";
import type { StudyMessage } from "./study-model";
import { inspectionView } from "./inspection-view";

type Builder = HtmlBuilder<StudyMessage>;

export function panelView(
  selection: EngineSelection,
  variant: VariantId,
  h: Builder,
  inspectionOpen = true,
) {
  switch (selection._tag) {
    case "Overview":
      return overviewView(variant, h);
    case "Part":
      return partView(selection.part, selection.index, h, inspectionOpen);
    case "Missing":
      return h.article
        .key("missing")
        .children(
          h.h1.children("That part isn't here."),
          h.p.children(h.a.attr("href", engineHref).children("Back to the whole engine")),
        );
  }
}

const systems: ReadonlyArray<{ readonly name: string; readonly ids: ReadonlyArray<PartId> }> = [
  { name: "Turning force", ids: ["crankshaft", "rods", "pistons"] },
  {
    name: "Breathing, spark and timing",
    ids: ["head", "valves", "camshafts", "timing-chain", "vanos", "ignition"],
  },
  {
    name: "Holding it together",
    ids: ["block", "head-gasket", "oil-pan", "valve-cover", "front-end", "back-end"],
  },
  {
    name: "Cooling, oil and air",
    ids: ["cooling", "breathing", "intake-fuel", "oil-circuit", "exhaust"],
  },
];

function overviewView(variant: VariantId, h: Builder) {
  return h.article.key("overview").children(
    h.h1.children("Inside the BMW M54"),
    h.p
      .class("m54-lede")
      .children(
        "The straight six from the E46, taken apart one piece at a time. What each part does, how it fails, what seals it, and what to order when you rebuild it.",
      ),
    h.p.children(
      "Drag the engine to look around it. Click any part to open it, or start with the crankshaft and work outwards.",
    ),
    systems.map(({ name, ids }) =>
      h.section
        .key(name)
        .children(
          h.h2.children(name),
          h.ul
            .class("m54-parts")
            .children(
              ids
                .flatMap((id) => parts.filter((part) => part.id === id))
                .map((part) =>
                  h.li
                    .key(part.id)
                    .children(
                      h.a
                        .attr("href", partHref(part.id))
                        .children(h.strong.children(part.name), h.span.children(part.summary)),
                    ),
                ),
            ),
        ),
    ),
    h.section.children(
      h.h2.children("Three sizes, one engine"),
      h.p.children(
        "The 2.2 has a narrower bore. The 2.5 and 3.0 share a bore, and the 3.0 gets its extra capacity from a longer stroke. To fit that stroke in the same block, its rods are 10 mm shorter.",
      ),
      sizesView(variant, h),
    ),
    nextChapters.length > 0
      ? h.section.children(
          h.h2.children("Still to come"),
          h.dl
            .class("m54-next")
            .children(
              nextChapters.map(({ name, question }) =>
                h.div.key(name).children(h.dt.children(name), h.dd.children(question)),
              ),
            ),
        )
      : null,
    accuracyView(h),
    sourcesView(["tisB22", "bmwE60Engine", "bmwE46Engines", "rodLength", "mahle", "valvetrain"], h),
  );
}

type SizeRow = { readonly label: string; readonly value: (variant: Variant) => string };

const sizeRows: ReadonlyArray<SizeRow> = [
  { label: "Capacity", value: ({ displacement }) => `${displacement.toLocaleString("en")} cc` },
  { label: "Bore", value: ({ bore }) => `${bore} mm` },
  { label: "Stroke", value: ({ stroke }) => `${stroke} mm` },
  { label: "Rod length", value: ({ rod }) => `${rod} mm` },
  { label: "Compression", value: ({ compression }) => compression },
  { label: "Power", value: ({ power }) => power },
  { label: "Torque", value: ({ torque }) => torque },
  {
    label: "Mean piston speed at 6,500 rpm",
    value: (variant) => `${meanPistonSpeed(variant, 6500).toFixed(1)} m/s`,
  },
];

function sizesView(selected: VariantId, h: Builder) {
  return h.div
    .class("m54-table")
    .attr("tabindex", "0")
    .attr("role", "region")
    .attr("aria-label", "M54 sizes compared")
    .children(
      h.table.children(
        h.thead.children(
          h.tr.children(
            h.th.attr("scope", "col").children("M54"),
            variantList.map(({ id, litres }) =>
              h.th
                .key(id)
                .attr("scope", "col")
                .class(id === selected ? "is-selected" : "")
                .children(litres),
            ),
          ),
        ),
        h.tbody.children(
          sizeRows.map(({ label, value }) =>
            h.tr.key(label).children(
              h.th.attr("scope", "row").children(label),
              variantList.map((variant) =>
                h.td
                  .key(variant.id)
                  .class(variant.id === selected ? "is-selected" : "")
                  .children(value(variant)),
              ),
            ),
          ),
        ),
      ),
    );
}

function partView(part: Part, index: number, h: Builder, inspectionOpen: boolean) {
  const previous = parts[index - 1];
  const next = parts[index + 1];
  const cited: ReadonlyArray<Evidence> = [
    ...part.sources,
    ...part.failures.map(({ evidence }) => evidence),
    ...part.refit.map(({ evidence }) => evidence),
    ...part.tools.map(({ evidence }) => evidence),
    ...part.spares.map(({ source }) => source),
  ];
  const sourceIds = [...new Set(cited)].filter((evidence) => evidence !== "practice");
  return h.article.key(part.id).children(
    h.a.class("m54-back").attr("href", engineHref).children("Whole engine"),
    h.h1.children(part.name),
    h.p.class("m54-lede").children(part.summary),
    inspectionView(part.id, inspectionOpen, h),
    part.job.map((text) => h.p.key(text).children(text)),
    h.aside
      .class("m54-try")
      .attr("aria-label", "Try this on the model")
      .children(h.strong.children("Try it"), h.p.children(part.tryThis)),
    part.seal ? h.section.children(h.h2.children("How it seals"), h.p.children(part.seal)) : null,
    notesView("How it fails", part.failures, h),
    notesView("When you take it apart", part.refit, h),
    toolsView(part.tools, h),
    h.section.children(
      h.h2.children("Parts to order"),
      h.p
        .class("m54-small")
        .children(
          "Listed for a European right-hand-drive E46 320Ci coupé. The 2.5 and 3.0 differ in places. These come from a third-party copy of the catalogue, so check your VIN before buying.",
        ),
      h.ul
        .class("m54-spares")
        .children(
          part.spares.map(({ name, number, quantity, note }) =>
            h.li
              .key(number)
              .children(
                h.span.class("m54-spare-name").children(name, note ? h.small.children(note) : null),
                h.code.children(number),
                h.span
                  .class("m54-spare-quantity")
                  .children(/^\d+$/.test(quantity) ? `× ${quantity}` : quantity),
              ),
          ),
        ),
    ),
    sourcesView(sourceIds, h),
    h.nav
      .class("m54-step")
      .attr("aria-label", "Next and previous parts")
      .children(
        previous
          ? h.a
              .attr("href", partHref(previous.id))
              .attr("rel", "prev")
              .children(h.small.children("Previous"), previous.name)
          : h.span,
        next
          ? h.a
              .attr("href", partHref(next.id))
              .attr("rel", "next")
              .children(h.small.children("Next"), next.name)
          : h.span,
      ),
  );
}

function notesView(title: string, notes: ReadonlyArray<Note>, h: Builder) {
  return h.section.children(
    h.h2.children(title),
    h.dl
      .class("m54-notes")
      .children(
        notes.map(({ title, text, evidence }) =>
          h.div
            .key(title)
            .children(h.dt.children(title), h.dd.children(text, " ", evidenceView(evidence, h))),
        ),
      ),
  );
}

function toolsView(tools: ReadonlyArray<Tool>, h: Builder) {
  if (tools.length === 0) {
    return null;
  }
  return h.section.children(
    h.h2.children("Tools you'll need"),
    h.dl
      .class("m54-tools")
      .children(
        tools.map(({ name, spec, kind, purpose, evidence }) =>
          h.div
            .key(name)
            .children(
              h.dt.children(
                h.span.class("m54-tool-name").children(name),
                spec ? h.code.children(spec) : null,
                h.span.class("m54-tool-kind").children(kind),
              ),
              h.dd.children(purpose, " ", evidenceView(evidence, h)),
            ),
        ),
      ),
  );
}

function evidenceView(evidence: Evidence, h: Builder) {
  if (evidence === "practice") {
    return h.span.class("m54-evidence").children("General workshop practice");
  }
  const { title, href, kind } = sources[evidence];
  return h.a
    .class("m54-evidence")
    .attr("href", href)
    .attr("target", "_blank")
    .attr("rel", "noopener")
    .attr("title", title)
    .children(kind);
}

function sourcesView(ids: ReadonlyArray<SourceId>, h: Builder) {
  return h.details
    .class("m54-sources")
    .children(
      h.summary.children(`Sources (${ids.length})`),
      h.ul.children(
        ids.map((id) =>
          h.li
            .key(id)
            .children(
              h.a
                .attr("href", sources[id].href)
                .attr("target", "_blank")
                .attr("rel", "noopener")
                .children(sources[id].title),
              h.small.children(sources[id].kind),
            ),
        ),
      ),
      h.p
        .class("m54-small")
        .children(
          "Checked 22 December 2026. Written with AI assistance. Use BMW's repair instructions for your car when doing the work.",
        ),
    );
}

function accuracyView(h: Builder) {
  return h.details
    .class("m54-sources")
    .children(
      h.summary.children("How accurate is the model?"),
      h.p.children(
        "Bore, stroke, rod length, valve size, firing order and the 2:1 cam drive use the published figures, so the motion is right. Cam timing is one fixed position from within the VANOS range. The 2.2 cam lift and duration are assumed to match the 2.5.",
      ),
      h.p.children(
        "The castings, bore spacing, lobe profiles, chain lengths, belts and accessories are simplified to show how the whole engine fits together. Do not measure anything from it.",
      ),
    );
}
