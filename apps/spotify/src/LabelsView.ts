import { labelKey } from "../shared/labels";
import type { LabelFacts, LabelLibrary } from "../shared/labels";
import { coverUrl } from "./cover-url";
import { reminderArtwork } from "../shared/reminder-artwork";
import { remindersEnabled, safeLink } from "./data";
import { CreditName } from "./CreditName";
import {
  albumCreditHref,
  artistCreditHref,
  creditParts,
  isSpotifyUrl,
  namesFor,
} from "./credit-links";
import { ArtistCredit } from "./ArtistCredit";
import { providerName } from "./provider";
import { LogRow } from "./LogRow";
import { ReminderAction } from "./ReminderAction";
import { Cover, Message, Room, number } from "./room";
import type { Model } from "./room";
import { labelHref } from "./route";
import { LabelEnrichmentStatus } from "./LabelEnrichmentStatus";
import "./labels.css";

type Library = typeof LabelLibrary.Type;
type Item = Library["items"][number];
type Release = {
  album: string;
  credited: string;
  url: string;
  image: string | null;
  source: string | null;
  artists: Map<string, boolean>;
  tracks: Map<string, Item>;
};
type Label = { name: string; releases: Map<string, Release> };

const coversOf = (label: Label, limit: number) => {
  const covers: Array<string> = [];
  for (const release of label.releases.values()) {
    if (release.image && !covers.includes(release.image)) {
      covers.push(release.image);
    }
    if (covers.length === limit) {
      break;
    }
  }
  return covers;
};

const rosterOf = (label: Label, limit: number, commaNames: ReadonlyArray<string>) => {
  const counts = new Map<string, number>();
  for (const release of label.releases.values()) {
    const individuals = new Set(
      [...release.artists].flatMap(([artist, spotify]) =>
        creditParts(artist, namesFor(spotify, commaNames)),
      ),
    );
    for (const artist of individuals) {
      counts.set(artist, (counts.get(artist) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([artist]) => artist);
};

const Roster = Room.fragment((h, artists: ReadonlyArray<string>) =>
  artists.flatMap((artist, index) => [
    index ? ", " : "",
    CreditName(h, artist, artistCreditHref(artist)),
  ]),
);

const Mosaic = Room.fragment((h, input: { label: Label; size: "small" | "large" }) => {
  const sources = coversOf(input.label, 4);
  const size = input.size === "large" && sources.length === 1 ? 640 : 300;
  const covers = sources.flatMap((source) => coverUrl(source, size) ?? []);
  return h.span
    .class(`crate crate-${input.size} crate-${Math.max(1, covers.length)}`)
    .attr("aria-hidden", "true")
    .children(
      h.span.class("crate-letter").children(input.label.name.slice(0, 1)),
      ...covers.map((cover) =>
        h.img
          .key(cover)
          .attr("src", cover)
          .attr("alt", "")
          .attr("loading", "lazy")
          .attr("decoding", "async")
          .attr("referrerpolicy", "no-referrer"),
      ),
    );
});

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
        credited: item.album,
        url: item.release,
        image: null,
        source: item.url.includes(".bandcamp.com/") ? (item.source ?? null) : null,
        artists: new Map(),
        tracks: new Map(),
      };
      label.releases.set(item.release, release);
    }
    release.image ??= reminderArtwork(item.image);
    if (item.artist) {
      release.artists.set(
        item.artist,
        isSpotifyUrl(item.url) && release.artists.get(item.artist) !== false,
      );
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

const pageSize = 40;
const letters = "#ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

const letterOf = (name: string) => {
  const first = labelKey(name).charAt(0).toUpperCase();
  return /^[A-Z]$/.test(first) ? first : "#";
};

const LabelsStatus = Room.fragment((h, input: { failed: boolean; indexing: boolean }) =>
  input.failed || input.indexing
    ? h.p
        .class("labels-status")
        .attr("role", "status")
        .children(
          input.indexing
            ? h.span.class("pending").children("Still indexing labels. Results may be incomplete.")
            : "Couldn’t load labels.",
          h.button
            .on("click", Message.RetryLabels())
            .children(input.indexing ? "Refresh" : "Retry"),
        )
    : null,
);

const LetterJump = Room.fragment((h, input: { available: ReadonlySet<string>; current: string }) =>
  h.div
    .class("letter-jump")
    .attr("role", "group")
    .attr("aria-label", "Labels starting with")
    .children(
      h.button
        .attr("aria-pressed", input.current === "" ? "true" : "false")
        .on("click", Message.LetteredLabels({ letter: "" }))
        .children("All"),
      ...letters.map((letter, index) =>
        h.button
          .key(letter)
          .attr("data-tone", String((index % 4) + 1))
          .attr("aria-pressed", input.current === letter ? "true" : "false")
          .disabled(!input.available.has(letter))
          .on("click", Message.LetteredLabels({ letter }))
          .children(letter),
      ),
    ),
);

const LetterSelect = Room.fragment(
  (h, input: { available: ReadonlySet<string>; current: string }) =>
    h.select
      .class("letter-select")
      .attr("aria-label", "Jump to labels starting with")
      .value(input.current)
      .on("change", ({ value }) => Message.LetteredLabels({ letter: value }))
      .children(
        h.option.key("all").attr("value", "").children("All letters"),
        ...letters
          .filter((letter) => input.available.has(letter) || letter === input.current)
          .map((letter) => h.option.key(letter).attr("value", letter).children(letter)),
      ),
);

const Directory = Room.fragment(
  (h, input: { labels: Map<string, Label>; m: typeof Model.Type; indexing: boolean }) => {
    const { labels, m } = input;
    const query = labelKey(m.labelQuery);
    const available = new Set([...labels.values()].map((label) => letterOf(label.name)));
    const visible = [...labels.entries()]
      .filter(
        ([key, label]) =>
          key.includes(query) && (m.labelLetter === "" || letterOf(label.name) === m.labelLetter),
      )
      .sort(([, a], [, b]) => {
        const difference = m.labelSort === "count" ? b.releases.size - a.releases.size : 0;
        return difference || a.name.localeCompare(b.name);
      });
    const pages = Math.max(1, Math.ceil(visible.length / pageSize));
    const page = Math.min(m.labelPage, pages - 1);
    const start = page * pageSize;
    const shown = visible.slice(start, start + pageSize);
    return h.div.class("log-block").children(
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
      LetterJump(h, { available, current: m.labelLetter }),
      LetterSelect(h, { available, current: m.labelLetter }),
      h.p
        .attr("role", "status")
        .class("labels-count")
        .children(
          visible.length
            ? `${number(visible.length)} ${visible.length === 1 ? "label" : "labels"}${
                pages > 1
                  ? ` · showing ${number(start + 1)} to ${number(start + shown.length)}`
                  : ""
              }`
            : "No labels match your search.",
        ),
      LabelsStatus(h, { failed: false, indexing: input.indexing }),
      h.ol.class("label-directory").children(
        ...shown.flatMap(([key, label], index) => {
          const letter = letterOf(label.name);
          const previous = shown[index - 1];
          const divider =
            m.labelSort === "name" && (!previous || letterOf(previous[1].name) !== letter)
              ? h.li
                  .key(`letter-${letter}`)
                  .class("label-letter")
                  .children(
                    h.div
                      .class("divider")
                      .attr("data-tone", String((letters.indexOf(letter) % 4) + 1))
                      .children(h.h2.children(letter)),
                  )
              : null;
          const roster = rosterOf(label, 2, m.creditNames);
          const heard = m.labels?.plays?.[key]?.plays ?? 0;
          return [
            divider,
            h.li
              .key(key)
              .class("label-card")
              .children(
                h.a
                  .attr("href", labelHref(label.name))
                  .children(
                    Mosaic(h, { label, size: "small" }),
                    h.strong.children(label.name),
                    h.span.children(
                      [
                        releaseCount(label),
                        heard ? `${number(heard)} ${heard === 1 ? "play" : "plays"}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    ),
                  ),
                roster.length ? h.p.class("label-card-roster").children(Roster(h, roster)) : null,
              ),
          ];
        }),
      ),
      pages > 1
        ? h.nav
            .class("label-pages")
            .attr("aria-label", "Label pages")
            .children(
              h.button
                .disabled(page === 0)
                .on("click", Message.PagedLabels({ page: page - 1 }))
                .children("Previous"),
              h.span.children(`Page ${page + 1} of ${pages}`),
              h.button
                .disabled(page >= pages - 1)
                .on("click", Message.PagedLabels({ page: page + 1 }))
                .children("Next"),
            )
        : null,
    );
  },
);

const ProviderTitle = Room.fragment((h, title: string, url: string) => {
  const link = safeLink(url);
  return link
    ? h.a.attr("href", link).attr("target", "_blank").attr("rel", "noreferrer").children(title)
    : h.strong.children(title);
});

const heardDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

const Facts = Room.fragment((h, facts: LabelFacts | undefined) => {
  if (!facts) {
    return h.p.class("label-sourced is-empty").children("No sourced label facts yet.");
  }
  const years = facts.begin
    ? facts.end
      ? `${facts.begin.slice(0, 4)} to ${facts.end.slice(0, 4)}`
      : `since ${facts.begin.slice(0, 4)}`
    : "";
  const line = [facts.type, facts.area, years].filter(Boolean).join(" · ");
  return h.div.class("label-sourced").children(
    line ? h.p.children(line) : null,
    h.p.class("label-links").children(
      ...facts.links.map((link) =>
        h.a
          .key(link.url)
          .attr("href", link.url)
          .attr("target", "_blank")
          .attr("rel", "noreferrer")
          .children(link.kind),
      ),
      h.a
        .class("label-source")
        .attr("href", facts.source)
        .attr("target", "_blank")
        .attr("rel", "noreferrer")
        .children(
          facts.source.startsWith("https://www.wikidata.org/")
            ? "Facts from Wikidata"
            : "Facts from MusicBrainz",
        ),
    ),
  );
});

const LabelHead = Room.fragment((h, input: { label: Label; m: typeof Model.Type }) => {
  const { label, m } = input;
  const key = labelKey(label.name);
  const heard = m.labels?.plays?.[key];
  const roster = rosterOf(label, 6, m.creditNames);
  const tracks = [...label.releases.values()].reduce(
    (sum, release) => sum + release.tracks.size,
    0,
  );
  return h.div
    .class("label-head")
    .children(
      Mosaic(h, { label, size: "large" }),
      h.div.children(
        h.h1.children(label.name),
        h.p
          .class("label-facts")
          .children(
            [
              releaseCount(label),
              tracks ? `${number(tracks)} saved ${tracks === 1 ? "track" : "tracks"}` : "",
            ]
              .filter(Boolean)
              .join(" · "),
          ),
        heard?.plays
          ? h.p
              .class("label-heard")
              .children(
                `${number(heard.plays)} ${heard.plays === 1 ? "play" : "plays"} from this label`,
                heard.last ? ` · last played ${heardDate.format(heard.last)}` : "",
              )
          : null,
        roster.length
          ? h.p.class("label-roster").children(h.span.children("Artists "), Roster(h, roster))
          : null,
        Facts(h, m.labels?.facts?.[key]),
      ),
    );
});

type GroupInput = { release: Release; commaNames: ReadonlyArray<string> };

const ReleaseGroup = Room.fragment((h, { release, commaNames }: GroupInput) => {
  const { album, credited, artists, url, image, tracks, source } = release;
  const [artist] = artists;
  const [solo, spotify = false] = artists.size === 1 && artist ? artist : [];
  const credit = solo ? albumCreditHref(solo, credited) : null;
  const external = credit ? safeLink(url) : null;
  return h.section.key(url).children(
    h.div.class("label-release").children(
      Cover(h, image, album),
      h.div.children(
        h.h2.children(credit ? CreditName(h, album, credit) : ProviderTitle(h, album, url)),
        h.p.children(
          solo
            ? ArtistCredit(h, solo, undefined, namesFor(spotify, commaNames))
            : `${number(tracks.size)} saved tracks`,
        ),
        external
          ? h.p.children(
              ProviderTitle(h, `Open on ${providerName(external) ?? "Bandcamp"}`, external),
            )
          : null,
        source ? h.p.children(ProviderTitle(h, "Label credit from Bandcamp", source)) : null,
      ),
      remindersEnabled
        ? ReminderAction(
            h,
            {
              kind: url.includes(".bandcamp.com/track/") ? "track" : "album",
              title: album,
              url: safeLink(url),
            },
            true,
          )
        : null,
    ),
    tracks.size
      ? h.ol.class("log-list").children(
          ...[...tracks.values()].map((track, index) =>
            LogRow(h, {
              id: `label-${url.replaceAll(/[^a-z0-9]/gi, "-").slice(-30)}-${index}`,
              key: track.url,
              kind: "track",
              title: track.title,
              href: track.url,
              art: null,
              tag: "no-cover",
              credit: track.artist,
              commaNames: namesFor(isSpotifyUrl(track.url), commaNames),
              release: "",
              source: null,
              time: null,
              lead: null,
              plays: null,
              reminderUrl: safeLink(track.url),
            }),
          ),
        )
      : null,
  );
});

export const LabelsView = Room.fragment((h, m: typeof Model.Type) => {
  const { labels, labelsStatus, labelName } = m;
  const index = labels && directory(labels);
  const label = labelName ? index?.get(labelKey(labelName)) : null;
  const indexing = labels?.indexing === true && labelsStatus === "ready";
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home recording labels")
    .children(
      labelName ? h.a.class("back-link").attr("href", "#/labels").children("All labels") : null,
      label
        ? LabelHead(h, { label, m })
        : h.div
            .class("view-heading")
            .children(
              h.h1.children(labelName ?? "Labels"),
              labelName ? null : h.p.children("Credited on releases in the saved library"),
            ),
      labelsStatus === "loading"
        ? h.p.class("listening-loading").attr("role", "status").children("Loading labels…")
        : null,
      labelsStatus === "failed" || (indexing && labelName)
        ? LabelsStatus(h, { failed: labelsStatus === "failed", indexing })
        : null,
      labelsStatus === "ready" && !labelName ? LabelEnrichmentStatus(h, labels?.enrichment) : null,
      index && !labelName && index.size ? Directory(h, { labels: index, m, indexing }) : null,
      label
        ? h.div.children(
            ...[...label.releases.values()].map((r) =>
              ReleaseGroup(h, { release: r, commaNames: m.creditNames }),
            ),
          )
        : null,
      labelsStatus === "ready" && !indexing && (!index?.size || (labelName && !label))
        ? h.p
            .class("listening-empty")
            .children(labelName ? "No releases found for this label." : "No label credits yet.")
        : null,
    );
});
