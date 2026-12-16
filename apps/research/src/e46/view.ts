import { Html } from "effect/ui/html";
import type { Message } from "../app";
import type { HtmlBuilder } from "../ui-types";
import { boardTitle, prints } from "./board";
import { Canvas } from "./canvas";
import "./styles.css";

export function e46View(h: HtmlBuilder<Message>) {
  const control = (action: string, label: string, text: string) =>
    h.button.attr("type", "button").attr("data-action", action).attr("aria-label", label).attr("title", label).children(text);
  return {
    title: boardTitle,
    body: h.main.class("e46").attr("id", "main-content").ref(Html.ref("main-content", "main"))
      .attr("tabindex", "-1").attr("aria-label", boardTitle).onMount(Canvas({})).children(
        h.div.class("wall").children(
          h.div.class("paper identity").children(
            h.h1.children("E46"),
            h.div.children(h.strong.children("320Ci"), h.span.children("02.2001 / ZW"), h.span.children("M54B22")),
          ),
          h.div.class("paper finishes").children(
            h.div.children(["#20242b", "#8a3823", "#9b5831", "#b7b5ae"].map(color => h.span.style({ background: color }))),
            "Leather & brushed aluminium",
          ),
          h.div.class("paper memo").children("A little lower. Still enough tyre for a long drive."),
          h.div.class("paper six").children("Keep the straight-six?"),
          prints.map(({ x, y, width, tilt, title, alt, src }, index) =>
            h.button.key(title).class("paper print").attr("type", "button").attr("data-index", String(index))
              .style({ left: `${x}px`, top: `${y}px`, width: `${width}px`, rotate: `${tilt}deg` }).children(
                h.img.attr("src", src).attr("alt", alt).attr("draggable", "false"),
                h.span.children(title),
              )),
        ),
        h.header.children(h.strong.children("E46 / 320Ci"), h.span.children("Drag to pan · Pinch to zoom · Click a photo")),
        h.nav.attr("aria-label", "Board controls").children(
          control("out", "Zoom out", "−"), control("actual", "Actual size", "100%"),
          control("in", "Zoom in", "+"), control("fit", "Fit all references", "Fit"),
          control("reset", "Restore original layout", "Reset"),
        ),
        h.dialog.attr("aria-labelledby", "photo-title").children(
          h.img.attr("alt", ""),
          h.div.children(h.h2.attr("id", "photo-title"), h.p, h.a.attr("target", "_blank").attr("rel", "noopener")),
          control("close", "Close photo", "×"),
        ),
      ),
  };
}
