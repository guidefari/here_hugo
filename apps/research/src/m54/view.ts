import { Html } from "effect/ui/html";
import { PickedEnginePart } from "../app";
import type { Message, Model } from "../app";
import { indexTriggerView, markView } from "../compass/view";
import type { Document, HtmlBuilder } from "../ui-types";
import { engineHref, engineSelection, engineTitle, partHref } from "./parts";
import { EngineStudy } from "./study";
import "./styles.css";

export function engineView(model: Model, h: HtmlBuilder<Message>): Document {
  return {
    title: engineTitle(model.path),
    body: h.div.class("m54").children(
      h.a.class("skip-link").attr("href", "#main-content").children("Skip to the engine"),
      h.header.class("m54-bar").children(
        markView(h),
        h.nav.attr("aria-label", "Engine study").children(
          h.a
            .attr("href", engineHref)
            .attr(
              "aria-current",
              engineSelection(model.path)._tag === "Overview" ? "page" : "false",
            )
            .children("M54 engine"),
          h.a.attr("href", "/e46/").children("E46 board"),
          indexTriggerView(h),
        ),
      ),
      h.main
        .attr("id", "main-content")
        .ref(Html.ref("main-content", "main"))
        .attr("tabindex", "-1")
        .children(
          EngineStudy(h, {
            key: "m54-study",
            props: { path: model.path },
            onEmit: { ChosePart: ({ part }) => PickedEnginePart({ href: partHref(part) }) },
          }),
        ),
    ),
  };
}
