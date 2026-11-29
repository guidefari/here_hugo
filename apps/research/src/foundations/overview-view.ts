import { Array, Option, Result } from "effect";
import { Html } from "@effect/ui/html";
import type { HtmlBuilder } from "../ui-types";
import type { Message } from "../app";
import { openDecisions, passes, topicRecord } from "./curriculum";
import type { StudyPass } from "./curriculum";
import { detailHeadingId, findModule, moduleHref, moduleNumber } from "./map";

export function overviewDetail(h: HtmlBuilder<Message>) {
  return h.article.class("fm-detail is-overview").attr("aria-labelledby", detailHeadingId).children(
    h.p.class("fm-kicker").children("How to use it"),
    h.h2.attr("id", detailHeadingId).ref(Html.ref(detailHeadingId, "h2")).attr("tabindex", "-1").class("fm-detail-title").children("Structure for coverage, curiosity for entry points"),
    h.p.children("Pick a module to see its central question, topics, and an experiment, then follow what helps first and what builds on it. Or start from a project question and walk its route through the concepts."),
    h.p.children("A project can send you into an operating-systems question without a semester of maths first. The map keeps the missing foundations visible instead of quietly dropping them."),
    h.h3.children("Five passes, revisited at greater depth"),
    h.ol.class("fm-passes").children(passes.map((pass) => h.li.key(`pass-${pass.number}`).children(passView(pass, h)))),
    h.p.class("fm-note").children("A project question can move a topic forward. Record the prerequisite it exposes and return to it, rather than finishing three textbooks before continuing."),
    h.h3.children("Keep one small record per topic"),
    h.dl.class("fm-facts is-compact").children(topicRecord.flatMap(([term, description]) => [
      h.dt.children(term), h.dd.children(description),
    ])),
    h.p.class("fm-quiet").children("A lightweight status such as unexplored, recognizable, explainable, or applied, with a date and evidence, works as a learning signal, not a certification. This page records no progress."),
    h.h3.children("Decisions still open"),
    h.ul.children(openDecisions.map((decision) => h.li.key(decision).children(decision))),
  );
}

function passView(pass: StudyPass, h: HtmlBuilder<Message>) {
  return h.div.class("fm-pass").children(
    h.strong.children(pass.title),
    h.p.children(pass.summary),
    h.ul.class("fm-pass-modules").attr("aria-label", `Modules in pass ${pass.number}`).children(
      moduleChips(pass.modules, "", h),
      moduleChips(pass.alongside, " alongside", h),
      pass.includesBreadth ? h.li.key("breadth").children(
        h.a.attr("href", "#fm-breadth-title").class("fm-chip is-small").children("A breadth area"),
      ) : null,
    ),
  );
}

function moduleChips(ids: ReadonlyArray<string>, suffix: string, h: HtmlBuilder<Message>) {
  return Array.filterMap(ids, (id) => Option.match(findModule(id), {
    onNone: () => Result.failVoid,
    onSome: (module) => Result.succeed(h.li.key(`${module.id}${suffix}`).children(
      h.a.attr("href", moduleHref(module)).class(`fm-chip is-small${suffix ? " is-alongside" : ""}`).children(
        `${moduleNumber(module)} ${module.short}${suffix}`,
      ),
    )),
  }));
}
