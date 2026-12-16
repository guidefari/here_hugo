import type { Html } from "effect/ui/html";

export interface RunControls {
  readonly playing: boolean;
}

export function runStatusLine<Msg>(h: Html.H<Msg>, status: string, playing: boolean) {
  return h.p
    .class("walkthrough-run-status")
    .attr("role", "status")
    .attr("aria-live", "polite")
    .children(playing ? status : "Read the code, then press Play.");
}
