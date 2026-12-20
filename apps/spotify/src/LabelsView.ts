import { labelKey } from "../shared/labels";
import type { LabelLibrary } from "../shared/labels";
import { reminderArtwork } from "../shared/reminder-artwork";
import { remindersEnabled, safeLink } from "./data";
import { RecordingLink } from "./ListeningParts";
import { ReminderAction } from "./ReminderAction";
import { Cover, Message, Room, number } from "./room";
import type { Model } from "./room";
import { labelHref } from "./route";
import "./labels.css";

type Library = typeof LabelLibrary.Type;
type Item = Library["items"][number];
type Release = {
  album: string;
  url: string;
  image: string | null;
  source: string | null;
  artists: Set<string>;
  tracks: Map<string, Item>;
};
type Label = { name: string; releases: Map<string, Release> };

const indexes = new WeakMap<Library, Map<string, Label>>();

function directory(library: Library) {
  const cached = indexes.get(library);
  if (cached) {
    return cached;
  }
  const labels = new Map<string, Label>();
  for (const item of library.items) {
    const key = labelKey(item.label);
    let label = labels.get(key);
    if (!label) {
      label = { name: item.label, releases: new Map() };
      labels.set(key, label);
    }
    let release = label.releases.get(item.release);
    if (!release) {
      release = {
        album: item.album || item.title,
        url: item.release,
        image: null,
        source: item.url.includes(".bandcamp.com/") ? (item.source ?? null) : null,
        artists: new Set(),
        tracks: new Map(),
      };
      label.releases.set(item.release, release);
    }
    release.image ??= reminderArtwork(item.image);
    if (item.artist) {
      release.artists.add(item.artist);
    }
    if (item.url !== item.release) {
      release.tracks.set(item.url, item);
    }
  }
  indexes.set(library, labels);
  return labels;
}

const releaseCount = (label: Label) =>
  `${number(label.releases.size)} ${label.releases.size === 1 ? "release" : "releases"}`;

const Directory = Room.fragment((h, labels: Map<string, Label>, m: typeof Model.Type) => {
  const query = labelKey(m.labelQuery);
  const visible = [...labels.entries()]
    .filter(([key]) => key.includes(query))
    .sort(([, a], [, b]) => {
      const difference = m.labelSort === "count" ? b.releases.size - a.releases.size : 0;
      return difference || a.name.localeCompare(b.name);
    });
  return h.div.children(
    h.div
      .class("playlist-search-row saved-search label-search")
      .attr("role", "search")
      .children(
        h.input
          .attr("type", "search")
          .attr("aria-label", "Search labels")
          .attr("placeholder", "Search labels…")
          .value(m.labelQuery)
          .on("input", ({ value }) => Message.SearchedLabels({ query: value })),
        h.select
          .attr("aria-label", "Sort labels")
          .value(m.labelSort)
          .on("change", ({ value }) =>
            Message.SortedLabels({ sort: value === "name" ? "name" : "count" }),
          )
          .children(
            h.option.attr("value", "count").children("Most releases"),
            h.option.attr("value", "name").children("Alphabetical"),
          ),
      ),
    h.p
      .attr("role", "status")
      .children(
        visible.length
          ? `${number(visible.length)} ${visible.length === 1 ? "label" : "labels"}`
          : "No labels match your search.",
      ),
    h.ol
      .class("label-directory")
      .children(
        ...visible.map(([key, label]) =>
          h.li
            .key(key)
            .children(
              h.a
                .attr("href", labelHref(label.name))
                .children(h.strong.children(label.name), h.span.children(releaseCount(label))),
            ),
        ),
      ),
  );
});

const ProviderTitle = Room.fragment((h, title: string, url: string) => {
  const link = safeLink(url);
  return link
    ? h.a.attr("href", link).attr("target", "_blank").attr("rel", "noreferrer").children(title)
    : h.strong.children(title);
});

const ReleaseGroup = Room.fragment((h, release: Release) => {
  const { album, artists, url, image, tracks, source } = release;
  return h.section.key(url).children(
    h.div.class("label-release").children(
      Cover(h, image, album),
      h.div.children(
        h.h2.children(ProviderTitle(h, album, url)),
        h.p.children(artists.size === 1 ? [...artists][0] : `${number(tracks.size)} saved tracks`),
        source ? h.p.children(ProviderTitle(h, "Credit source", source)) : null,
      ),
      remindersEnabled
        ? ReminderAction(h, {
            kind: url.includes(".bandcamp.com/track/") ? "track" : "album",
            title: album,
            url: safeLink(url),
          })
        : null,
    ),
    tracks.size
      ? h.ol.children(
          ...[...tracks.values()].map((track) =>
            h.li
              .key(track.url)
              .class("recording-edition")
              .children(
                h.div.children(
                  ProviderTitle(h, track.title, track.url),
                  h.p.children(track.artist),
                ),
                RecordingLink(h, track.url, track.title),
                remindersEnabled
                  ? ReminderAction(h, {
                      kind: "track",
                      title: track.title,
                      url: safeLink(track.url),
                    })
                  : null,
              ),
          ),
        )
      : null,
  );
});

export const LabelsView = Room.fragment((h, m: typeof Model.Type) => {
  const { labels, labelsStatus, labelName } = m;
  const index = labels && directory(labels);
  const label = labelName ? index?.get(labelKey(labelName)) : null;
  const indexing = labels?.indexing && labelsStatus === "ready";
  return h.main.class("listening-home recording labels").children(
    labelName ? h.a.attr("href", "#/labels").children("All labels") : null,
    h.div
      .class("view-heading")
      .children(
        h.h1.children(label?.name ?? labelName ?? "Labels"),
        label ? h.p.children(releaseCount(label)) : null,
      ),
    labelsStatus === "loading"
      ? h.p.class("listening-loading").attr("role", "status").children("Loading labels…")
      : null,
    labelsStatus === "failed" || indexing
      ? h.div
          .class("listening-notice")
          .attr("role", "status")
          .children(
            h.p.children(
              indexing
                ? "Still indexing labels. Results may be incomplete."
                : "Couldn’t load labels.",
            ),
            h.button.on("click", Message.RetryLabels()).children(indexing ? "Refresh" : "Retry"),
          )
      : null,
    index && !labelName && index.size ? Directory(h, index, m) : null,
    label ? h.div.children(...[...label.releases.values()].map((r) => ReleaseGroup(h, r))) : null,
    labelsStatus === "ready" && !indexing && (!index?.size || (labelName && !label))
      ? h.p
          .class("listening-empty")
          .children(labelName ? "No releases found for this label." : "No label credits yet.")
      : null,
  );
});
