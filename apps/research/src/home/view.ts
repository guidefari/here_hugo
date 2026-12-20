import type { HtmlBuilder } from "../ui-types";
import type { Message, Model } from "../app";
import { formatDate } from "../report";
import { rooms } from "../rooms";
import { ledgerView } from "./ledger-view";
import { roomTilesView } from "./rooms-view";
import { pagesView } from "./pages-view";
import "./styles.css";

export function homeView(model: Model, h: HtmlBuilder<Message>) {
  const reports = model.reports.filter((report) => !report.parent);
  const notes = model.reports.length - reports.length;
  const latest = reports
    .map((report) => report.updated ?? report.date)
    .sort()
    .at(-1);
  return h.div.class("home").children(
    h.section
      .class("home-hero")
      .attr("aria-labelledby", "home-title")
      .children(
        h.p
          .class("home-kicker")
          .children(
            h.span.children("The research shelf"),
            h.span.children(`${reports.length} reports · ${notes} notes · ${rooms.length} rooms`),
            latest ? h.span.children(`Last shelved ${formatDate(latest)}`) : null,
          ),
        h.h1.attr("id", "home-title").children("A place to read ", h.em.children("the research.")),
        h.p
          .class("home-lede")
          .children(
            "Evidence, source notes, and open questions from my agents. Kept separate from the articles I write myself, and arranged as rooms you can wander between.",
          ),
        h.p
          .class("home-hint")
          .attr("aria-hidden", "true")
          .children(
            "Press ",
            h.kbd.children("/"),
            " for the index, or ",
            h.kbd.children("g"),
            " and a room's letter to jump.",
          ),
        h.nav
          .class("home-browse")
          .attr("aria-label", "On this page")
          .children(
            h.a.attr("href", "#rooms").children("Rooms"),
            h.a.attr("href", "#library").children("Reports and source notes"),
            h.a.attr("href", "#pages").children("Experiments and studies"),
          ),
      ),
    roomTilesView(h),
    ledgerView(model, h),
    pagesView(h),
  );
}
