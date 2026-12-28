import { factsLine, factsSummary, labelKey } from "../shared/labels";
import type { LabelDirectoryEntry, LabelFacts, LabelImage, LabelLibrary } from "../shared/labels";
import { coverUrl } from "./cover-url";
import { MusicLink } from "./MusicLink";
import { artistCreditHref } from "./credit-links";
import { CoverImage, Message, Room, number } from "./room";
import type { CoverSlot, Model } from "./room";
import { labelHref } from "./route";
import { CoverTile, TileGrid } from "./CoverTile";
import { count, meta } from "./counts";
import { coversOf, labelIndex, rosterOf } from "./label-index";
import type { Label } from "./label-index";
import { LabelReleases } from "./LabelReleases";
import { ownerPlayback } from "./OwnerPlayerControls";
import { Notice } from "./Notice";
import { PageHeader, binOf } from "./PageHeader";
import { Divider } from "./PageSection";
import { LabelEnrichmentStatus } from "./LabelEnrichmentStatus";
import "./labels.css";

const Roster = Room.fragment((h, artists: ReadonlyArray<string>) =>
  artists.flatMap((artist, index) => [
    index ? ", " : "",
    MusicLink(h, artist, artistCreditHref(artist)),
  ]),
);

const Mosaic = Room.fragment((h, input: { name: string; covers: ReadonlyArray<string> }) => {
  const covers = input.covers.flatMap((source) => coverUrl(source, 300) ?? []);
  return h.span
    .class(`crate crate-${Math.max(1, covers.length)}`)
    .attr("aria-hidden", "true")
    .children(
      h.span.class("crate-letter").children(input.name.slice(0, 1)),
      ...covers.map((cover) => CoverImage(h, cover, covers.length > 1 ? "rack" : "tile")),
    );
});

const LabelPicture = Room.fragment(
  (
    h,
    input: {
      name: string;
      covers: ReadonlyArray<string>;
      image: LabelImage | undefined;
      slot: CoverSlot;
    },
  ) => {
    const src = coverUrl(input.image?.url, input.slot === "header" ? 640 : 300);
    return h.span
      .class("label-picture")
      .attr("aria-hidden", "true")
      .children(
        Mosaic(h, input),
        src
          ? h.span
              .class("label-logo")
              .attr("data-image-fallback", "")
              .children(CoverImage(h, src, input.slot))
          : null,
      );
  },
);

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

function directoryFromLibrary(
  library: typeof LabelLibrary.Type,
  commaNames: ReadonlyArray<string>,
): ReadonlyArray<LabelDirectoryEntry> {
  const index = labelIndex(library);
  return [...index.entries()].map(([key, label]) => {
    const heard = library.plays?.[key]?.plays;
    const sourced = library.facts?.[key];
    const entry: LabelDirectoryEntry = {
      ...(sourced && { about: factsSummary(sourced) }),
      ...(library.images?.[key] && { image: library.images[key] }),
      key,
      name: label.name,
      releases: label.releases.size,
      covers: coversOf(label, 4),
      roster: rosterOf(label, 2, commaNames),
    };
    return heard && heard > 0 ? { ...entry, plays: heard } : entry;
  });
}

const availableLettersCache = new WeakMap<
  ReadonlyArray<LabelDirectoryEntry>,
  ReadonlySet<string>
>();
function availableLetters(entries: ReadonlyArray<LabelDirectoryEntry>) {
  const cached = availableLettersCache.get(entries);
  if (cached) {
    return cached;
  }
  const lettersSet = new Set(entries.map((label) => letterOf(label.name)));
  availableLettersCache.set(entries, lettersSet);
  return lettersSet;
}

let lastDirArgs: {
  entries: ReadonlyArray<LabelDirectoryEntry>;
  query: string;
  letter: string;
  sort: "count" | "name";
  sourced: boolean;
  result: ReadonlyArray<LabelDirectoryEntry>;
} | null = null;

function filterDirectory(
  entries: ReadonlyArray<LabelDirectoryEntry>,
  query: string,
  letter: string,
  sort: "count" | "name",
  sourced: boolean,
) {
  if (
    lastDirArgs &&
    lastDirArgs.entries === entries &&
    lastDirArgs.query === query &&
    lastDirArgs.letter === letter &&
    lastDirArgs.sort === sort &&
    lastDirArgs.sourced === sourced
  ) {
    return lastDirArgs.result;
  }
  const result = entries
    .filter(
      (label) =>
        label.key.includes(query) &&
        (letter === "" || letterOf(label.name) === letter) &&
        (!sourced || label.about !== undefined),
    )
    .sort((a, b) => {
      const difference = sort === "count" ? b.releases - a.releases : 0;
      return difference || a.name.localeCompare(b.name);
    });
  lastDirArgs = { entries, query, letter, sort, sourced, result };
  return result;
}

const Directory = Room.fragment(
  (
    h,
    input: {
      entries: ReadonlyArray<LabelDirectoryEntry>;
      m: typeof Model.Type;
      indexing: boolean;
    },
  ) => {
    const { entries, m } = input;
    const query = labelKey(m.labelQuery);
    const available = availableLetters(entries);
    const visible = filterDirectory(entries, query, m.labelLetter, m.labelSort, m.labelSourced);
    const withFacts = entries.filter((label) => label.about !== undefined).length;
    const pages = Math.max(1, Math.ceil(visible.length / pageSize));
    const page = Math.min(m.labelPage, pages - 1);
    const start = page * pageSize;
    const shown = visible.slice(start, start + pageSize);
    return h.div.class("log-block").children(
      h.div
        .class("playlist-search-row label-search")
        .attr("role", "search")
        .children(
          h.input
            .attr("type", "search")
            .attr("aria-label", "Search labels")
            .attr("placeholder", "Search labels…")
            .value(m.labelQuery)
            .on("input", ({ value }) => Message.SearchedLabels({ query: value })),
          h.select
            .class("field")
            .attr("aria-label", "Sort labels")
            .value(m.labelSort)
            .on("change", ({ value }) =>
              Message.SortedLabels({ sort: value === "name" ? "name" : "count" }),
            )
            .children(
              h.option.attr("value", "count").children("Most releases"),
              h.option.attr("value", "name").children("Alphabetical"),
            ),
          h.button
            .class("button label-facts-filter")
            .attr("type", "button")
            .attr("aria-pressed", m.labelSourced ? "true" : "false")
            .on("click", Message.ToggledSourcedLabels())
            .children(`With facts · ${number(withFacts)}`),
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
      TileGrid(
        h,
        shown.flatMap((label, index) => {
          const letter = letterOf(label.name);
          const previous = shown[index - 1];
          const divider =
            m.labelSort === "name" && (!previous || letterOf(previous.name) !== letter)
              ? h.li
                  .key(`letter-${letter}`)
                  .class("label-letter")
                  .children(
                    Divider(h, {
                      label: letter,
                      note: null,
                      tone: String((letters.indexOf(letter) % 4) + 1),
                    }),
                  )
              : null;
          const heard = label.plays ?? 0;
          return [
            divider,
            CoverTile(h, {
              key: label.key,
              title: label.name,
              href: labelHref(label.name),
              art: null,
              picture: LabelPicture(h, {
                name: label.name,
                covers: label.covers,
                image: label.image,
                slot: "tile",
              }),
              credit: label.roster.length ? Roster(h, label.roster) : null,
              meta: meta(count(label.releases, "release"), heard > 0 && count(heard, "play")),
              extra: label.about ? h.p.class("label-about").children(label.about) : null,
            }),
          ];
        }),
      ),
      pages > 1
        ? h.nav
            .class("label-pages")
            .attr("aria-label", "Label pages")
            .children(
              h.button
                .class("button")
                .disabled(page === 0)
                .on("click", Message.PagedLabels({ page: page - 1 }))
                .children("Previous"),
              h.span.children(`Page ${page + 1} of ${pages}`),
              h.button
                .class("button")
                .disabled(page >= pages - 1)
                .on("click", Message.PagedLabels({ page: page + 1 }))
                .children("Next"),
            )
        : null,
    );
  },
);

const heardDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

const Facts = Room.fragment((h, facts: LabelFacts | undefined) => {
  if (!facts) {
    return h.p.class("label-sourced is-empty").children("No sourced label facts yet.");
  }
  const line = factsLine(facts);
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
            : facts.source.startsWith("https://musicbrainz.org/")
              ? "Facts from MusicBrainz"
              : "Facts from Bandcamp",
        ),
    ),
  );
});

const LabelHeader = Room.fragment(
  (h, input: { label: Label; source: typeof LabelLibrary.Type; m: typeof Model.Type }) => {
    const { label, source, m } = input;
    const key = labelKey(label.name);
    const heard = source.plays?.[key];
    const roster = rosterOf(label, 6, m.creditNames);
    const tracks = [...label.releases.values()].reduce(
      (sum, release) => sum + release.tracks.size,
      0,
    );
    return PageHeader(h, {
      title: label.name,
      art: binOf(coversOf(label, 5)),
      picture: source.images?.[key]
        ? LabelPicture(h, {
            name: label.name,
            covers: coversOf(label, 4),
            image: source.images[key],
            slot: "header",
          })
        : null,
      release: roster.length ? Roster(h, roster) : null,
      meta: meta(
        count(label.releases.size, "release"),
        tracks > 0 && count(tracks, "saved track"),
        heard ? heard.plays > 0 && count(heard.plays, "play") : null,
        heard?.last ? `last played ${heardDate.format(heard.last)}` : null,
      ),
      details: [
        Facts(h, source.facts?.[key]),
        source.images?.[key]
          ? h.a
              .class("label-image-source")
              .attr("href", source.images[key].source)
              .attr("target", "_blank")
              .attr("rel", "noreferrer")
              .children(
                source.images[key].source.startsWith("https://www.wikidata.org/")
                  ? "Logo from Wikidata"
                  : source.images[key].source.startsWith("https://musicbrainz.org/")
                    ? "Logo from MusicBrainz"
                    : "Image from Bandcamp",
              )
          : null,
      ],
    });
  },
);

export const LabelsView = Room.fragment((h, m: typeof Model.Type) => {
  const { labels, labelDirectory, labelDetails, labelDetailStatus, labelsStatus, labelName } = m;
  const detailSource = labelName ? (labelDetails[labelKey(labelName)] ?? labels) : null;
  const detailIndex = detailSource && labelIndex(detailSource);
  const label = labelName ? detailIndex?.get(labelKey(labelName)) : null;
  const entries = !labelName
    ? (labelDirectory?.labels ?? (labels ? directoryFromLibrary(labels, m.creditNames) : null))
    : null;
  const status = labelName ? (detailSource ? "ready" : labelDetailStatus) : labelsStatus;
  const indexing =
    (labelName ? detailSource?.indexing : (labelDirectory?.indexing ?? labels?.indexing)) ===
      true && status === "ready";
  const enrichment = labelDirectory?.enrichment ?? labels?.enrichment;
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home labels")
    .children(
      labelName ? h.a.class("back-link").attr("href", "#/labels").children("All labels") : null,
      label && detailSource
        ? LabelHeader(h, { label, source: detailSource, m })
        : PageHeader(h, {
            title: labelName ?? "Labels",
            meta: labelName ? null : "Credited on releases in the saved library",
          }),
      status === "loading" ? Notice(h, { state: "loading", text: "Loading labels…" }) : null,
      status === "failed" || (indexing && labelName)
        ? LabelsStatus(h, { failed: status === "failed", indexing })
        : null,
      status === "ready" && !labelName ? LabelEnrichmentStatus(h, enrichment) : null,
      entries && !labelName && entries.length ? Directory(h, { entries, m, indexing }) : null,
      label
        ? LabelReleases(h, {
            label,
            open: m.labelRelease,
            commaNames: m.creditNames,
            playback: ownerPlayback(m),
          })
        : null,
      status === "ready" && !indexing && ((!labelName && !entries?.length) || (labelName && !label))
        ? Notice(h, {
            state: "empty",
            text: labelName ? "No releases found for this label." : "No label credits yet.",
          })
        : null,
    );
});
