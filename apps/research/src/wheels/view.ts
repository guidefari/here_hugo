import { Option } from "effect";
import { Html } from "@effect/ui/html";
import type { Document, HtmlBuilder } from "../ui-types";
import type { Message, Model } from "../app";
import { findWheel } from "./catalogue";
import { chartView } from "./chart";
import { sourcesPanel } from "./sources";
import { overviewStage, sourcesPanelId, wheelStage } from "./stage";
import { indexTriggerView, markView } from "../compass/view";
import "./styles.css";

export function wheelAtlasView(model: Model, h: HtmlBuilder<Message>): Document {
  const path = model.path.replace(/\/$/, "");
  const selected = findWheel(model.path);
  const isOverview = path === "/wheels";
  return {
    title: `${Option.match(selected, { onNone: () => "The wheel atlas", onSome: (wheel) => `BMW ${wheel.name}` })} | Guide Fari Research`,
    body: h.div.class(`wheel-atlas${isOverview ? " is-overview" : ""}`).children(
      h.a.class("skip-link").attr("href", "#main-content").children("Skip to the wheel"),
      h.header.class("atlas-bar").children(
        markView(h),
        h.p.class("atlas-name").children("BMW wheel atlas"),
        h.nav.attr("aria-label", "Atlas").children(
          h.a.attr("href", "/wheels/").attr("aria-current", isOverview ? "page" : "false").children("Overview"),
          h.button.attr("type", "button").class("atlas-link-button").attr("popovertarget", sourcesPanelId).children("Sources and notes"),
          indexTriggerView(h),
        ),
      ),
      chartView(selected, h),
      Option.match(selected, {
        onNone: () => isOverview ? overviewStage(h) : missingStage(h),
        onSome: (wheel) => wheelStage(wheel, model.wheelView, model.wheelPhoto, h),
      }),
      sourcesPanel(selected, model.sourcesOpen, h),
    ),
  };
}

function missingStage(h: HtmlBuilder<Message>) {
  return h.main.attr("id", "main-content").ref(Html.ref("main-content", "main")).class("atlas-stage is-missing").attr("tabindex", "-1").children(
    h.h1.attr("id", "atlas-title").ref(Html.ref("atlas-title", "h1")).attr("tabindex", "-1").children("Style not found."),
    h.a.attr("href", "/wheels/").class("atlas-button").children("← Back to the overview"),
  );
}
