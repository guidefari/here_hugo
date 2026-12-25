import { Mount } from "effect/ui";
import { Effect, Schema, Stream } from "effect";
import {
  hoverText,
  listenForTypeDismissal,
  normalizeHoverKey,
  placeTooltip,
  proseView,
  restingPositions,
} from "@here/annotated-code";
import type {
  HoverEntry,
  HoverMessages,
  Line,
  ProseReference,
  ProseViewClasses,
} from "@here/annotated-code";
import type { HtmlBuilder } from "../ui-types";
import {
  DismissedPileupHover,
  HoveredPileupToken,
  PILEUP_HOVER_DISMISS_EVENT,
  PinnedPileupToken,
  SelectedPileupCase,
  SelectedPileupScenario,
  SelectedPileupVariant,
} from "../app";
import type { Message, Model } from "../app";
import compiledLab from "../../.generated/pileup-tokens.json";
import { pileupScenarios, resolvePileupSelection, surprisingCases } from "./scenarios";
import type { RawLine, Scenario } from "./scenarios";
import "./styles.css";

type CompiledVariant = {
  readonly lines: ReadonlyArray<Line>;
  readonly references: ReadonlyArray<ProseReference>;
};

const labByKey: Readonly<Record<string, CompiledVariant>> = compiledLab;

const LINE_HEIGHT_EM = 1.65;
const PILEUP_TOOLTIP_ID = "pileup-type-tooltip";

const PILEUP_PROSE_CLASSES: ProseViewClasses = {
  inlineCode: "pl-inline-code",
  hover: "pl-hover",
  proseHover: "pl-prose-hover",
  active: "is-active",
  glue: "pl-prose-glue",
  tooltipId: PILEUP_TOOLTIP_ID,
};

const PILEUP_TOOLTIP_SELECTORS = {
  tooltip: ".pl-tooltip",
  activeAnchor: ".pl-hover.is-active",
};

export const SyncPileupTooltip = Mount.makeStream(
  "SyncPileupTooltip",
  {
    args: {
      active: Schema.NullOr(Schema.String),
      pinned: Schema.Boolean,
      ready: Schema.Boolean,
    },
  },
  (node: HTMLElement, initial, changes) => {
    let current = initial;
    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    const clearTimer = () => {
      if (closeTimer !== undefined) {
        clearTimeout(closeTimer);
        closeTimer = undefined;
      }
    };
    const dispatchDismiss = (key: string) => {
      node.ownerDocument.dispatchEvent(
        new CustomEvent(PILEUP_HOVER_DISMISS_EVENT, { detail: key }),
      );
    };
    const stopOutside = listenForTypeDismissal(node, dispatchDismiss, PILEUP_TOOLTIP_SELECTORS);
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || current.active === null || current.pinned) {
        clearTimer();
        return;
      }
      const path = event.composedPath();
      const anchor = node.querySelector(PILEUP_TOOLTIP_SELECTORS.activeAnchor);
      const tooltip = node.querySelector(PILEUP_TOOLTIP_SELECTORS.tooltip);
      const inside =
        (anchor !== null && path.includes(anchor)) || (tooltip !== null && path.includes(tooltip));
      if (inside) {
        clearTimer();
        return;
      }
      if (closeTimer === undefined) {
        const key = current.active;
        closeTimer = setTimeout(() => {
          closeTimer = undefined;
          if (current.active === key && !current.pinned) {
            dispatchDismiss(key);
          }
        }, 160);
      }
    };
    node.ownerDocument.addEventListener("pointermove", onPointerMove, { passive: true });
    return Stream.concat(Stream.make(initial), changes).pipe(
      Stream.tap((next) =>
        Effect.sync(() => {
          current = next;
          clearTimer();
          if (next.active !== null) {
            requestAnimationFrame(() => placeTooltip(node, PILEUP_TOOLTIP_SELECTORS));
          }
        }),
      ),
      Stream.drain,
      Stream.ensuring(
        Effect.sync(() => {
          clearTimer();
          stopOutside();
          node.ownerDocument.removeEventListener("pointermove", onPointerMove);
        }),
      ),
    );
  },
);

function familyLines(family: Scenario["family"]): ReadonlyArray<RawLine> {
  const seen = new Map<string, RawLine>();
  for (const scenario of pileupScenarios) {
    if (scenario.family !== family) {
      continue;
    }
    for (const variant of scenario.variants) {
      for (const line of variant.lines) {
        if (!seen.has(line.id)) {
          seen.set(line.id, line);
        }
      }
    }
  }
  return [...seen.values()];
}

function renderTooltipDoc(h: HtmlBuilder<Message>, summary: string) {
  return summary
    .split(/(`[^`]+`)/u)
    .map((part, index) =>
      part.startsWith("`") && part.endsWith("`") && part.length > 2
        ? h.code.key(`doc:${index}`).class("pl-tooltip-inline").children(part.slice(1, -1))
        : part,
    );
}

const runtimeLinePool = familyLines("runtime");
const domLinePool = familyLines("dom");

export function pileupLabView(model: Model, h: HtmlBuilder<Message>) {
  const { scenario, variant } = resolvePileupSelection(model.pileupScenario, model.pileupVariant);
  const compiled = labByKey[`${scenario.id}:${variant.id}`] ?? { lines: [], references: [] };
  const compiledLineById = new Map(compiled.lines.map((line) => [line.id, line]));
  const pool = scenario.family === "dom" ? domLinePool : runtimeLinePool;
  const activePositions = new Map(variant.lines.map((line, index) => [line.id, index]));
  const activeRoles = new Map(variant.lines.map((line) => [line.id, line.role]));
  const resting = restingPositions(
    pool.map((line) => line.id),
    activePositions,
  );
  const hasInjected = variant.lines.some((line) => line.role === "scenario");

  const hover: HoverMessages<Message> = {
    active: model.pileupHover,
    show: (key) => HoveredPileupToken({ key }),
    pin: (key) => PinnedPileupToken({ key }),
  };

  const proseCodeKey = model.pileupHover?.startsWith("prose:")
    ? normalizeHoverKey(model.pileupHover)
    : undefined;
  const referencedLines =
    proseCodeKey !== undefined
      ? compiled.references.find((ref) => ref.key === proseCodeKey)?.lines
      : undefined;
  const hasReferencedFocus = referencedLines !== undefined && referencedLines.length > 0;
  const activeHoverRef = hoverText(compiled, model.pileupHover);
  const activeEntry: HoverEntry | undefined =
    activeHoverRef !== undefined && model.pileupHovers !== null
      ? model.pileupHovers[activeHoverRef]
      : undefined;
  const tooltipVisible = activeHoverRef !== undefined;
  const tooltipLoading = tooltipVisible && model.pileupHovers === null;

  return h.figure
    .class(`pileup-lab is-${variant.outcome}`)
    .attr("aria-label", "Interactive memory leak harness")
    .onMount(
      SyncPileupTooltip({
        active: model.pileupHover,
        pinned: model.pileupHoverPinned,
        ready: model.pileupHovers !== null,
      }),
    )
    .children(
      h.div.class("pl-controls").children(
        h.div
          .class("pl-group")
          .attr("role", "group")
          .attr("aria-label", "Scenario")
          .children(
            h.span.class("pl-label").children("Scenario"),
            h.div.class("pl-pills").children(
              pileupScenarios.map((entry) =>
                h.button
                  .key(entry.id)
                  .attr("type", "button")
                  .class(`pl-pill${entry.id === scenario.id ? " is-active" : ""}`)
                  .attr("aria-pressed", `${entry.id === scenario.id}`)
                  .on("click", SelectedPileupScenario({ scenario: entry.id }))
                  .children(entry.label),
              ),
            ),
          ),
        scenario.variants.length > 1
          ? h.div
              .class("pl-group pl-variants")
              .attr("role", "group")
              .attr("aria-label", `${scenario.label} variant`)
              .children(
                h.span.class("pl-label").children("Variant"),
                h.div.class("pl-pills").children(
                  scenario.variants.map((entry) =>
                    h.button
                      .key(`${scenario.id}:${entry.id}`)
                      .attr("type", "button")
                      .class(
                        `pl-pill is-variant is-${entry.outcome}${entry.id === variant.id ? " is-active" : ""}`,
                      )
                      .attr("aria-pressed", `${entry.id === variant.id}`)
                      .on("click", SelectedPileupVariant({ variant: entry.id }))
                      .children(entry.label),
                  ),
                ),
              )
          : null,
      ),
      h.div.class("pl-stage").children(
        h.div
          .class("pl-chrome")
          .children(
            h.span
              .class("pl-file")
              .children(`apps/research/examples/resource-pileup/${scenario.file}`),
            h.span.class(`pl-badge is-${variant.outcome}`).children(variant.outcomeLabel),
          ),
        h.div
          .class("pl-code-scroll")
          .attr("tabindex", "0")
          .attr("role", "region")
          .attr("aria-label", `${scenario.label} code`)
          .children(
            h.pre
              .class("pl-code")
              .style({
                height: `calc(${variant.lines.length * LINE_HEIGHT_EM}em + 2 * var(--pl-pad))`,
              })
              .children(
                h.code.children(
                  pool.map((line) => {
                    const position = activePositions.get(line.id);
                    const visible = position !== undefined;
                    const role = activeRoles.get(line.id) ?? line.role;
                    const injected = visible && role === "scenario";
                    const referenced =
                      visible && hasReferencedFocus && referencedLines.includes(line.id);
                    const quiet =
                      visible &&
                      (hasReferencedFocus ? !referenced : hasInjected && role === "harness");
                    const row = position ?? resting.get(line.id) ?? 0;
                    const tokens = compiledLineById.get(line.id)?.tokens ?? [
                      { text: line.text, light: "inherit", dark: "inherit" },
                    ];
                    return h.span
                      .key(`${scenario.family}:${line.id}`)
                      .class(
                        [
                          "pl-line",
                          visible && "is-visible",
                          injected && "is-injected",
                          referenced && "is-referenced-line",
                          quiet && "is-quiet",
                        ]
                          .filter(Boolean)
                          .join(" "),
                      )
                      .attr("aria-hidden", `${!visible}`)
                      .style({ transform: `translateY(${row * LINE_HEIGHT_EM}em)` })
                      .children(
                        h.span
                          .class("pl-gutter")
                          .attr("aria-hidden", "true")
                          .children(
                            h.span.class("pl-num").children(visible ? `${row + 1}` : ""),
                            h.span.class("pl-mark").children(injected ? "+" : " "),
                          ),
                        tokens.map((token, index) => {
                          const tokenKey = `${line.id}:${index}`;
                          if (token.hover === undefined || !visible) {
                            return h.span
                              .key(tokenKey)
                              .class("pl-tok")
                              .style({ "--tok-light": token.light, "--tok-dark": token.dark })
                              .children(token.text);
                          }
                          const active = model.pileupHover === tokenKey;
                          return h.button
                            .key(tokenKey)
                            .class(
                              [
                                "pl-hover",
                                active && "is-active",
                                proseCodeKey === tokenKey && "is-referenced",
                              ]
                                .filter(Boolean)
                                .join(" "),
                            )
                            .attr("type", "button")
                            .attr("data-hover-key", tokenKey)
                            .attr("aria-describedby", active ? PILEUP_TOOLTIP_ID : undefined)
                            .style({ "--tok-light": token.light, "--tok-dark": token.dark })
                            .on("pointerenter", ({ pointerType }) =>
                              pointerType === "mouse" ? hover.show(tokenKey) : undefined,
                            )
                            .on("focus", hover.show(tokenKey))
                            .on("click", PinnedPileupToken({ key: tokenKey }))
                            .children(token.text);
                        }),
                        "\n",
                      );
                  }),
                ),
              ),
          ),
        h.div
          .class("pl-readout")
          .attr("aria-live", "polite")
          .children(
            h.div.class("pl-stats").children(
              variant.metrics.map((metric) =>
                h.div
                  .key(metric.label)
                  .class(`pl-stat is-${variant.outcome}`)
                  .children(
                    h.div
                      .class("pl-stat-top")
                      .children(
                        h.span.class("pl-stat-label").children(metric.label),
                        h.span.class("pl-stat-caption").children(metric.caption),
                      ),
                    h.div
                      .class("pl-stat-figure-row")
                      .children(
                        h.strong
                          .class(`pl-stat-figure is-${variant.outcome}`)
                          .children(metric.figure),
                        h.span.class("pl-stat-unit").children(metric.unit),
                      ),
                    h.div
                      .class("pl-meter")
                      .attr("aria-hidden", "true")
                      .children(
                        h.span
                          .class(`pl-meter-fill is-${variant.outcome}`)
                          .style({ transform: `scaleX(${variant.ratio})` }),
                      ),
                  ),
              ),
            ),
            h.p
              .class("pl-summary")
              .children(
                ...proseView(
                  h,
                  variant.summary,
                  compiled.references,
                  hover,
                  `${scenario.id}:${variant.id}`,
                  PILEUP_PROSE_CLASSES,
                ),
              ),
          ),
      ),
      h.section
        .class("pl-notes")
        .attr("aria-label", "Three surprising results")
        .children(
          h.p
            .class("pl-notes-heading")
            .children("Three surprising cases — click to load in harness"),
          h.div.class("pl-notes-grid").children(
            surprisingCases.map((entry) => {
              const active = entry.scenario === scenario.id && entry.variant === variant.id;
              return h.div
                .key(entry.id)
                .class(`pl-note-card${active ? " is-active" : ""}`)
                .children(
                  h.button
                    .attr("type", "button")
                    .class("pl-note-trigger")
                    .attr("aria-pressed", `${active}`)
                    .on(
                      "click",
                      SelectedPileupCase({ scenario: entry.scenario, variant: entry.variant }),
                    )
                    .children(
                      h.span.class("pl-note-kicker").children(entry.kicker),
                      " ",
                      h.strong.class("pl-note-title").children(entry.title),
                    ),
                  h.p
                    .class("pl-note-detail")
                    .children(
                      entry.detail,
                      entry.source !== undefined
                        ? h.sup
                            .class("cite")
                            .children(
                              h.a
                                .attr("href", `#source-${entry.source}`)
                                .attr("aria-label", `Source ${entry.source}`)
                                .children(`[${entry.source}]`),
                            )
                        : null,
                    ),
                );
            }),
          ),
        ),
      h.div
        .class(`pl-tooltip${model.pileupHoverPinned ? " is-pinned" : ""}`)
        .attr("id", PILEUP_TOOLTIP_ID)
        .attr("role", "tooltip")
        .attr("hidden", tooltipVisible ? undefined : "")
        .children(
          tooltipLoading
            ? h.span.class("pl-tooltip-loading").children("Loading definition…")
            : activeEntry !== undefined
              ? [
                  h.div.class("pl-tooltip-head").children(
                    h.code.class("pl-tooltip-sig").children(activeEntry.signature),
                    model.pileupHoverPinned && model.pileupHover !== null
                      ? h.button
                          .attr("type", "button")
                          .class("pl-tooltip-close")
                          .attr("aria-label", "Close definition")
                          .on("click", DismissedPileupHover({ key: model.pileupHover }))
                          .children("×")
                      : null,
                  ),
                  activeEntry.summary !== undefined
                    ? h.p
                        .class("pl-tooltip-doc")
                        .children(...renderTooltipDoc(h, activeEntry.summary))
                    : null,
                  activeEntry.mdnUrl !== undefined
                    ? h.div
                        .class("pl-tooltip-foot")
                        .children(
                          h.a
                            .class("pl-tooltip-mdn")
                            .attr("href", activeEntry.mdnUrl)
                            .attr("target", "_blank")
                            .attr("rel", "noopener noreferrer")
                            .children("MDN Reference ↗"),
                        )
                    : null,
                ]
              : activeHoverRef !== undefined
                ? h.code.class("pl-tooltip-sig").children(activeHoverRef)
                : null,
        ),
    );
}
