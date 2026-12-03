import { Array } from "effect";
import type { HtmlBuilder } from "../ui-types";
import { ChangedIndexQuery, ClosedIndex, OpenedIndex, PressedIndexEnter } from "../app";
import type { Message, Model } from "../app";
import { formatDate } from "../report";
import { elsewhere, roomFor, rooms } from "../rooms";
import type { Room, RoomId } from "../rooms";
import { indexEntries } from "./entries";
import type { IndexEntry } from "./entries";
import "./styles.css";

const indexQueryId = "index-query";

export function markView(h: HtmlBuilder<Message>) {
  return h.a.class("compass-mark").attr("href", "/").children(
    h.span.class("compass-mark-glyph").children("GF"),
    h.span.class("compass-mark-word").children(" Research"),
  );
}

export function indexTriggerView(h: HtmlBuilder<Message>) {
  return h.button.attr("type", "button").class("compass-trigger")
    .attr("aria-haspopup", "dialog").attr("aria-keyshortcuts", "/")
    .on("click", () => OpenedIndex()).children(
      "Index",
      h.kbd.attr("aria-hidden", "true").children("/"),
    );
}

export function compassChipView(h: HtmlBuilder<Message>) {
  return h.div.class("compass-chip").children(markView(h), indexTriggerView(h));
}

export function siteBarView(model: Model, h: HtmlBuilder<Message>) {
  const current = roomFor(model.path);
  return h.header.class("site-header compass-bar").children(
    h.a.class("skip-link").attr("href", "#main-content").children("Skip to content"),
    markView(h),
    h.nav.class("compass-rooms").attr("aria-label", "Rooms").children(
      h.ol.children(rooms.map((room) => h.li.key(room.id).children(
        roomLink(room, h)
          .attr("aria-current", currentAttribute(model.path, room, current))
          .children(h.span.class("compass-number").attr("aria-hidden", "true").children(room.number), room.name),
      ))),
    ),
    indexTriggerView(h),
  );
}

export function siteFooterView(h: HtmlBuilder<Message>) {
  return h.footer.class("site-footer").children(
    h.div.class("colophon").children(
      h.p.children("Agent-generated research, collected by ", h.a.attr("href", "https://guidefari.com").children("Guide Fari"), "."),
      h.p.children("Research notes, not finished articles. Follow the sources and check the dates."),
    ),
    keysView(h),
    h.ul.class("colophon-links").children(elsewhere.map((link) => h.li.key(link.href).children(
      h.a.attr("href", link.href).attr("target", "_top").children(link.name),
    ))),
  );
}

export function keysView(h: HtmlBuilder<Message>) {
  return h.dl.class("compass-keys").attr("aria-label", "Keyboard shortcuts").children(
    h.div.children(h.dt.children(h.kbd.children("/")), h.dd.children("Index")),
    rooms.map((room) => h.div.key(room.id).children(
      h.dt.children(h.kbd.children("g"), h.kbd.children(room.key)),
      h.dd.children(room.name),
    )),
  );
}

export function indexDialogView(model: Model, h: HtmlBuilder<Message>) {
  return h.dialog.class("compass-index").attr("aria-labelledby", "index-title")
    .modal(model.indexOpen).on("cancel", () => ClosedIndex())
    .children(model.indexOpen ? indexBody(model, h) : null);
}

function indexBody(model: Model, h: HtmlBuilder<Message>) {
  const query = model.indexQuery.trim();
  return h.div.class("ix").children(
    h.header.class("ix-head").children(
      h.p.class("ix-kicker").children("The index"),
      h.h2.attr("id", "index-title").children("Go anywhere."),
      h.button.attr("type", "button").class("ix-close").attr("aria-label", "Close the index")
        .on("click", () => ClosedIndex()).children("Esc"),
    ),
    h.search.class("ix-search").children(
      h.label.attr("for", indexQueryId).children("Search rooms, reports and notes"),
      h.input.attr("id", indexQueryId).attr("type", "search").attr("autocomplete", "off").attr("autofocus", "")
        .attr("spellcheck", "false").value(model.indexQuery)
        .on("input", ({ value }) => ChangedIndexQuery({ value }))
        .on("keydown", ({ key }) => key === "Enter" ? PressedIndexEnter() : undefined, { preventDefault: true }),
    ),
    query === "" ? overviewView(model, h) : resultsView(indexEntries(model.reports, query), h),
  );
}

function overviewView(model: Model, h: HtmlBuilder<Message>) {
  const current = roomFor(model.path);
  const reports = model.reports.filter((report) => !report.parent);
  return h.div.class("ix-overview").children(
    h.section.class("ix-section").attr("aria-labelledby", "ix-rooms").children(
      h.h3.attr("id", "ix-rooms").children("Rooms"),
      h.ol.class("ix-rooms").children(rooms.map((room) => h.li.key(room.id).children(
        roomLink(room, h).class(`ix-room is-${room.id}`).attr("aria-current", room.id === current ? "true" : "false").children(
          h.span.class("ix-room-number").attr("aria-hidden", "true").children(room.number),
          h.span.class("ix-room-name").children(room.name),
          h.span.class("ix-room-kicker").children(room.id === current ? "You are here" : room.kicker),
          h.span.class("ix-room-key").attr("aria-hidden", "true").children(h.kbd.children("g"), h.kbd.children(room.key)),
        ),
      ))),
    ),
    h.section.class("ix-section").attr("aria-labelledby", "ix-reports").children(
      h.h3.attr("id", "ix-reports").children("Reports"),
      h.ol.class("ix-reports").children(reports.map((report) => h.li.key(report.id).children(
        h.a.attr("href", `/reports/${report.id}/`)
          .attr("aria-current", model.path.startsWith(`/reports/${report.id}/`) ? "page" : "false").children(
            h.span.class("ix-date").children(formatDate(report.date)),
            h.span.class("ix-title").children(report.title),
          ),
      ))),
    ),
    h.section.class("ix-section").attr("aria-labelledby", "ix-elsewhere").children(
      h.h3.attr("id", "ix-elsewhere").children("Elsewhere"),
      h.ul.class("ix-elsewhere").children(elsewhere.map((link) => h.li.key(link.href).children(
        h.a.attr("href", link.href).attr("target", "_top").children(`${link.name} ↗`),
      ))),
    ),
  );
}

function resultsView(results: ReadonlyArray<IndexEntry>, h: HtmlBuilder<Message>) {
  return h.div.class("ix-results").children(
    h.p.class("ix-count").attr("aria-live", "polite").children(
      results.length === 1 ? "1 match" : `${results.length} matches`,
      results.length > 0 ? h.span.children(" · ", h.kbd.children("Enter"), " opens the first") : null,
    ),
    Array.match(results, {
      onEmpty: () => h.p.class("ix-empty").children("Nothing here by that name. Try a topic, like cache, secrets, or wheels."),
      onNonEmpty: (entries) => h.ol.children(entries.map((entry) => h.li.key(entry.href).children(
        h.a.attr("href", entry.href).attr("target", entry.reload ? "_top" : undefined).children(
          h.span.class(`ix-kind is-${entry.kind.toLowerCase()}`).children(entry.kind),
          h.span.class("ix-title").children(entry.title),
          h.span.class("ix-detail").children(entry.detail),
        ),
      ))),
    }),
  );
}

function roomLink(room: Room, h: HtmlBuilder<Message>) {
  const link = h.a.attr("href", room.href);
  return room.reload ? link.attr("target", "_top") : link;
}

function currentAttribute(path: string, room: Room, current: RoomId): "page" | "true" | "false" {
  if (room.id !== current) return "false";
  return path === room.href ? "page" : "true";
}
