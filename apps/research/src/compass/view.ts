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
  return h.a
    .class("compass-mark")
    .attr("href", "/")
    .children(
      h.span.class("compass-mark-glyph").children("GF"),
      h.span.class("compass-mark-word").children(" Research"),
    );
}

export function indexTriggerView(h: HtmlBuilder<Message>) {
  return h.button
    .attr("type", "button")
    .class("compass-trigger")
    .attr("aria-haspopup", "dialog")
    .attr("aria-keyshortcuts", "/")
    .on("click", () => OpenedIndex())
    .children("Index", h.kbd.attr("aria-hidden", "true").children("/"));
}

export function compassChipView(h: HtmlBuilder<Message>) {
  return h.div.class("compass-chip").children(markView(h), indexTriggerView(h));
}

function rssIcon(h: HtmlBuilder<Message>) {
  return h.svg
    .class("rss-icon")
    .attr("viewBox", "0 0 16 16")
    .attr("width", "14")
    .attr("height", "14")
    .attr("fill", "none")
    .attr("stroke", "currentColor")
    .attr("stroke-width", "1.6")
    .attr("stroke-linecap", "round")
    .attr("aria-hidden", "true")
    .children(
      h.circle
        .attr("cx", "3.5")
        .attr("cy", "12.5")
        .attr("r", "1.2")
        .attr("fill", "currentColor")
        .attr("stroke", "none"),
      h.path.attr("d", "M2.5 7.5a6 6 0 0 1 6 6"),
      h.path.attr("d", "M2.5 3a10.5 10.5 0 0 1 10.5 10.5"),
    );
}

export function siteBarView(model: Model, h: HtmlBuilder<Message>) {
  const current = roomFor(model.path);
  return h.header.class("site-header compass-bar").children(
    h.a.class("skip-link").attr("href", "#main-content").children("Skip to content"),
    markView(h),
    h.nav
      .class("compass-rooms")
      .attr("aria-label", "Rooms")
      .children(
        h.ol.children(
          rooms.map((room) =>
            h.li.key(room.id).children(
              roomLink(room, h)
                .attr("aria-current", currentAttribute(model.path, room, current))
                .children(
                  h.span.class("compass-number").attr("aria-hidden", "true").children(room.number),
                  room.name,
                ),
            ),
          ),
        ),
      ),
    h.div
      .class("compass-actions")
      .children(
        h.a
          .class("compass-rss")
          .attr("href", "/rss.xml")
          .attr("target", "_top")
          .attr("aria-label", "RSS feed")
          .children(rssIcon(h)),
        indexTriggerView(h),
      ),
  );
}

export function siteFooterView(h: HtmlBuilder<Message>) {
  return h.footer.class("site-footer").children(
    h.div
      .class("colophon")
      .children(
        h.p.children("Agent-generated research notes, collected by Guide Fari."),
        h.p.children("Not finished articles — follow the sources and check the dates."),
      ),
    h.nav.attr("aria-label", "Elsewhere").children(
      h.ul.class("colophon-links").children(
        elsewhere.map((link) =>
          h.li.key(link.href).children(
            h.a
              .attr("href", link.href)
              .attr("target", "_top")
              .children(
                link.href === "/rss.xml" ? rssIcon(h) : null,
                link.name,
                link.href.startsWith("http")
                  ? h.span.attr("aria-hidden", "true").children("↗")
                  : null,
              ),
          ),
        ),
      ),
    ),
  );
}

export function indexDialogView(model: Model, h: HtmlBuilder<Message>) {
  return h.dialog
    .class("compass-index")
    .attr("aria-labelledby", "index-title")
    .modal(model.indexOpen)
    .on("cancel", () => ClosedIndex())
    .children(model.indexOpen ? indexBody(model, h) : null);
}

function indexBody(model: Model, h: HtmlBuilder<Message>) {
  const query = model.indexQuery.trim();
  return h.div.class("ix").children(
    h.header.class("ix-head").children(
      h.p.class("ix-kicker").children("The index"),
      h.h2.attr("id", "index-title").children("Go anywhere."),
      h.button
        .attr("type", "button")
        .class("ix-close")
        .attr("aria-label", "Close the index")
        .on("click", () => ClosedIndex())
        .children("Esc"),
    ),
    h.search.class("ix-search").children(
      h.label.attr("for", indexQueryId).children("Search rooms, reports and notes"),
      h.input
        .attr("id", indexQueryId)
        .attr("type", "search")
        .attr("autocomplete", "off")
        .attr("autofocus", "")
        .attr("spellcheck", "false")
        .value(model.indexQuery)
        .on("input", ({ value }) => ChangedIndexQuery({ value }))
        .on("keydown", ({ key }) => (key === "Enter" ? PressedIndexEnter() : undefined), {
          preventDefault: true,
        }),
    ),
    query === "" ? overviewView(model, h) : resultsView(indexEntries(model.reports, query), h),
  );
}

function overviewView(model: Model, h: HtmlBuilder<Message>) {
  const current = roomFor(model.path);
  const reports = model.reports.filter((report) => !report.parent);
  return h.div.class("ix-overview").children(
    h.section
      .class("ix-section")
      .attr("aria-labelledby", "ix-rooms")
      .children(
        h.h3.attr("id", "ix-rooms").children("Rooms"),
        h.ol.class("ix-rooms").children(
          rooms.map((room) =>
            h.li.key(room.id).children(
              roomLink(room, h)
                .class(`ix-room is-${room.id}`)
                .attr("aria-current", room.id === current ? "true" : "false")
                .children(
                  h.span.class("ix-room-number").attr("aria-hidden", "true").children(room.number),
                  h.span.class("ix-room-name").children(room.name),
                  h.span
                    .class("ix-room-kicker")
                    .children(room.id === current ? "You are here" : room.kicker),
                  h.span
                    .class("ix-room-key")
                    .attr("aria-hidden", "true")
                    .children(h.kbd.children("g"), h.kbd.children(room.key)),
                ),
            ),
          ),
        ),
      ),
    h.section
      .class("ix-section")
      .attr("aria-labelledby", "ix-reports")
      .children(
        h.h3.attr("id", "ix-reports").children("Reports"),
        h.ol.class("ix-reports").children(
          reports.map((report) =>
            h.li.key(report.id).children(
              h.a
                .attr("href", `/reports/${report.id}/`)
                .attr(
                  "aria-current",
                  model.path.startsWith(`/reports/${report.id}/`) ? "page" : "false",
                )
                .children(
                  h.span.class("ix-date").children(formatDate(report.date)),
                  h.span.class("ix-title").children(report.title),
                ),
            ),
          ),
        ),
      ),
    h.section
      .class("ix-section")
      .attr("aria-labelledby", "ix-elsewhere")
      .children(
        h.h3.attr("id", "ix-elsewhere").children("Elsewhere"),
        h.ul
          .class("ix-elsewhere")
          .children(
            elsewhere.map((link) =>
              h.li
                .key(link.href)
                .children(
                  h.a.attr("href", link.href).attr("target", "_top").children(`${link.name} ↗`),
                ),
            ),
          ),
      ),
  );
}

function resultsView(results: ReadonlyArray<IndexEntry>, h: HtmlBuilder<Message>) {
  return h.div.class("ix-results").children(
    h.p
      .class("ix-count")
      .attr("aria-live", "polite")
      .children(
        results.length === 1 ? "1 match" : `${results.length} matches`,
        results.length > 0
          ? h.span.children(" · ", h.kbd.children("Enter"), " opens the first")
          : null,
      ),
    Array.match(results, {
      onEmpty: () =>
        h.p
          .class("ix-empty")
          .children("Nothing here by that name. Try a topic, like cache, secrets, or wheels."),
      onNonEmpty: (entries) =>
        h.ol.children(
          entries.map((entry) =>
            h.li.key(entry.href).children(
              h.a
                .attr("href", entry.href)
                .attr("target", entry.reload ? "_top" : undefined)
                .children(
                  h.span.class(`ix-kind is-${entry.kind.toLowerCase()}`).children(entry.kind),
                  h.span.class("ix-title").children(entry.title),
                  h.span.class("ix-detail").children(entry.detail),
                ),
            ),
          ),
        ),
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
