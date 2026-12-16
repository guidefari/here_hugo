import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";
import { stepIndexView } from "./step-index-view";
import { sectionAt, stepSections } from "./navigation";
import { adjacentDays } from "./series-nav";
import type { SeriesNav } from "./series-nav";

export interface ControlMessages<Msg> {
  readonly previous: Msg;
  readonly next: Msg;
  readonly select: (index: number) => Msg;
}

export interface Transport<Msg> {
  readonly primary:
    | { readonly kind: "play" | "pause" | "resume" | "replay"; readonly message: Msg }
    | { readonly kind: "idle" };
  readonly again: Msg | undefined;
  readonly stop: Msg | undefined;
  readonly resetLabel?: string;
}

const PRIMARY = {
  idle: { icon: "▶", label: "Play", shortcut: "Space" },
  play: { icon: "▶", label: "Play", shortcut: "Space" },
  pause: { icon: "❚❚", label: "Pause", shortcut: "Space" },
  resume: { icon: "▶", label: "Resume", shortcut: "Space" },
  replay: { icon: "▶", label: "Play again", shortcut: "r" },
} as const;

const PRESSED = {
  idle: undefined,
  play: undefined,
  pause: "false",
  resume: "true",
  replay: undefined,
} as const;

export function transportView<Msg>(h: Html.H<Msg>, transport: Transport<Msg>, reset = false) {
  const primary = PRIMARY[transport.primary.kind];
  const resetLabel = transport.resetLabel ?? (reset ? "Reset import" : "Run again");
  const message = transport.primary.kind === "idle" ? undefined : transport.primary.message;
  const again = h.button
    .class("walkthrough-transport-button")
    .attr("type", "button")
    .attr("aria-label", resetLabel)
    .attr("aria-keyshortcuts", reset || transport.resetLabel ? undefined : "r")
    .attr("title", reset || transport.resetLabel ? resetLabel : "Run again (r)")
    .attr("disabled", transport.again === undefined ? "" : undefined);
  const play = h.button
    .class(
      ["walkthrough-transport-button is-primary", transport.primary.kind === "play" && "is-ready"]
        .filter(Boolean)
        .join(" "),
    )
    .attr("type", "button")
    .attr("aria-label", primary.label)
    .attr("aria-keyshortcuts", primary.shortcut)
    .attr("title", `${primary.label} (${primary.shortcut === "Space" ? "space" : "r"})`)
    .attr("aria-pressed", PRESSED[transport.primary.kind])
    .attr("disabled", message === undefined ? "" : undefined);
  const stop = h.button
    .class("walkthrough-transport-button is-stop")
    .attr("type", "button")
    .attr("aria-label", "Cancel import")
    .attr("title", "Cancel import")
    .attr("disabled", transport.stop === undefined ? "" : undefined);
  return h.div
    .class("walkthrough-transport")
    .attr("role", "group")
    .attr("aria-label", "Demo")
    .children(
      (transport.again === undefined ? again : again.on("click", transport.again)).children(
        h.span.attr("aria-hidden", "true").children("↻"),
      ),
      (message === undefined ? play : play.on("click", message)).children(
        h.span.attr("aria-hidden", "true").children(primary.icon),
      ),
      (transport.stop === undefined ? stop : stop.on("click", transport.stop)).children(
        h.span.class("walkthrough-stop-icon").attr("aria-hidden", "true"),
      ),
    );
}

export function controlsView<Msg>(
  h: Html.H<Msg>,
  frames: ReadonlyArray<Frame>,
  index: number,
  messages: ControlMessages<Msg>,
  indexId: string,
  transport: Transport<Msg> | undefined,
  series?: SeriesNav,
) {
  const { previous: previousDay, next: nextDay } = adjacentDays(series);
  const finalIndex = frames.length - 1;
  const sections = stepSections(frames);
  const current = sectionAt(sections, index);
  const position = `Step ${index + 1} of ${frames.length}`;
  const summary = current?.label === undefined ? position : `${position}, ${current.label}`;
  return h.div.class("walkthrough-controls").children(
    h.nav
      .class("walkthrough-stepper")
      .attr("aria-label", "Walkthrough steps")
      .children(
        ...(transport ? [transportView(h, transport)] : []),
        h.div.class("walkthrough-section").children(
          h.button
            .class("walkthrough-section-toggle")
            .attr("type", "button")
            .attr("aria-label", `${summary}: show all steps`)
            .attr("popovertarget", indexId)
            .children(
              h.span.class("walkthrough-section-label").children(current?.label ?? "All steps"),
              h.span.class("walkthrough-section-chevron").attr("aria-hidden", "true").children(),
            ),
          stepIndexView(h, frames, sections, index, messages.select, indexId),
        ),
        h.div.class("walkthrough-local-navigation").children(
          index === 0 && previousDay
            ? h.a
                .class("walkthrough-step-button")
                .attr("href", previousDay.href)
                .attr("aria-label", `Previous day: ${previousDay.title}`)
                .children(h.span.attr("aria-hidden", "true").children("←"))
            : h.button
                .class("walkthrough-step-button")
                .attr("type", "button")
                .attr("aria-label", "Previous step")
                .attr("disabled", index === 0 ? "" : undefined)
                .on("click", messages.previous)
                .children(h.span.attr("aria-hidden", "true").children("←")),
          h.span
            .class("walkthrough-step-position")
            .attr("aria-hidden", "true")
            .children(`${index + 1} / ${frames.length}`),
          index === finalIndex && nextDay
            ? h.a
                .class("walkthrough-step-button")
                .attr("href", nextDay.href)
                .attr("aria-label", `Next day: ${nextDay.title}`)
                .children(h.span.attr("aria-hidden", "true").children("→"))
            : h.button
                .class("walkthrough-step-button")
                .attr("type", "button")
                .attr("aria-label", "Next step")
                .attr("disabled", index === finalIndex ? "" : undefined)
                .on("click", messages.next)
                .children(h.span.attr("aria-hidden", "true").children("→")),
        ),
      ),
  );
}
