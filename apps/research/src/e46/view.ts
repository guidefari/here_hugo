import { Html } from "effect/ui/html";
import type { Message } from "../app";
import type { HtmlBuilder } from "../ui-types";
import { boardTitle, topics } from "./board";
import { Canvas } from "./canvas";
import "./styles.css";

export function e46View(h: HtmlBuilder<Message>) {
  const control = (action: string, label: string, text: string) =>
    h.button.attr("type", "button").attr("data-action", action).attr("aria-label", label).attr("title", label).children(text);
  return {
    title: boardTitle,
    body: h.main.class("e46").attr("id", "main-content").ref(Html.ref("main-content", "main"))
      .attr("tabindex", "-1").attr("aria-label", boardTitle).onMount(Canvas({})).children(
        h.div.class("wall").children(topics.map(({ name, photos, question }, topic) =>
          h.section.key(name).class("cluster").attr("data-topic", String(topic)).children(
            h.button.class("compare").attr("type", "button").attr("data-action", "compare").children(
              h.small.children(`0${topic + 1}`), name, h.span.children(`Compare ${photos.length} ↗`),
            ),
            photos.slice(0, 2).map(({ id, title, alt, video }, index) =>
              h.button.key(id).class("paper print").attr("type", "button").attr("data-index", String(index)).children(
                h.img.attr("alt", alt).attr("draggable", "false").attr("decoding", "async"),
                h.span.children(video ? `▶ ${title}` : title),
              )),
            h.div.class("paper question").children(question),
          ))),
        h.header.children(
          h.h1.children("E46", h.span.children("320Ci / 02.2001")),
          h.div.class("topics").attr("aria-label", "Focus a topic").children(
            topics.map(({ name }, index) =>
              h.button.key(name).attr("type", "button").attr("data-focus", String(index)).children(name)),
          ),
        ),
        h.nav.attr("aria-label", "Board controls").children(
          control("out", "Zoom out", "−"), control("actual", "Actual size", "100%"),
          control("in", "Zoom in", "+"), control("fit", "Fit all references", "Fit"),
          control("reset", "Restore original layout", "Reset"),
        ),
        h.dialog.attr("aria-labelledby", "topic-title").children(
          h.h2.attr("id", "topic-title"), h.p.class("brief"),
          h.div.class("swatches").attr("hidden", "").children(
            ["#20242b", "#8a3823", "#9b5831", "#b7b5ae"].map(color => h.span.style({ background: color })),
          ),
          h.div.class("details").children([0, 1].map(i => h.article.key(String(i)).children(
            h.img.attr("alt", "").attr("decoding", "async"),
            h.video.attr("hidden", "").attr("controls", "").attr("playsinline", "").attr("preload", "none"),
            h.h3, h.p, h.a.class("source").attr("target", "_blank").attr("rel", "noopener"),
            h.a.class("original").attr("target", "_blank").attr("rel", "noopener").children("Full image ↗"),
          ))),
          h.div.class("strip").children(Array.from({ length: 7 }, (_, i) =>
            h.button.key(String(i)).attr("type", "button").attr("data-action", "jump").children(
              h.img.attr("alt", "").attr("decoding", "async"),
            ))),
          h.footer.children(
            control("prev", "Previous reference", "←"),
            h.span.attr("role", "status"),
            control("next", "Next reference", "→"),
            control("toggle", "Toggle comparison", "Compare"),
          ),
          control("close", "Close photo", "×"),
        ),
      ),
  };
}
