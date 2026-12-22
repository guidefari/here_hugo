import { safeLink, remindersEnabled } from "./data";
import { CoverTile, TileGrid } from "./CoverTile";
import { count, meta } from "./counts";
import { albumRefOf } from "./cover-url";
import { albumCreditHref, artistCreditHref, isSpotifyUrl, namesFor } from "./credit-links";
import { leadsOf } from "./label-index";
import type { Label, Release } from "./label-index";
import { LogRow } from "./LogRow";
import { MusicLink } from "./MusicLink";
import type { OwnerPlayback } from "./OwnerPlayerControls";
import { OpenIn } from "./PageHeader";
import { Section } from "./PageSection";
import { ReminderAction } from "./ReminderAction";
import { albumHref, labelHref } from "./route";
import { Cover, Icon, Room } from "./room";
import { icons } from "./icons";

type Shared = {
  readonly label: Label;
  readonly commaNames: ReadonlyArray<string>;
  readonly playback: OwnerPlayback;
};
type ReleaseInput = Shared & { readonly release: Release; readonly index: number };

const coverName = (index: number) => ({ viewTransitionName: `release-${index}` });

const Credit = Room.fragment((h, names: ReadonlyArray<string>) =>
  names.flatMap((name, index) => [index ? ", " : "", MusicLink(h, name, artistCreditHref(name))]),
);

const Songs = Room.fragment((h, { release, commaNames, index, playback }: ReleaseInput) => {
  const lead = leadsOf(release, commaNames).join(", ");
  return h.ol.class("log-list bare untimed").children(
    ...[...release.tracks.values()].map((track, position) =>
      LogRow(
        h,
        {
          id: `release-${index}-${position}`,
          key: track.url,
          kind: "track",
          title: track.title,
          href: track.url,
          art: null,
          bare: true,
          credit: track.artist === lead ? "" : track.artist,
          commaNames: namesFor(isSpotifyUrl(track.url), commaNames),
          release: "",
          source: null,
          time: null,
          lead: null,
          plays: null,
          reminderUrl: safeLink(track.url),
        },
        playback,
      ),
    ),
  );
});

const ReleasePanel = Room.fragment((h, input: ReleaseInput) => {
  const { release, label, commaNames, index } = input;
  const { album, credited, url, links, image, tracks, source } = release;
  const leads = leadsOf(release, commaNames);
  const [artist] = release.artists.size === 1 ? release.artists.keys() : leads;
  const page = albumHref(albumRefOf(url)) ?? (artist ? albumCreditHref(artist, credited) : null);
  const evidence = safeLink(source);
  return h.li
    .key("open-release")
    .id("open-release")
    .class("release-panel")
    .children(
      h.div
        .class("release-cover")
        .style(coverName(index))
        .children(Cover(h, image, album, "header")),
      h.div.class("release-text").children(
        h.h3.class("release-title").children(MusicLink(h, album, page)),
        h.p.class("release-credit").children(Credit(h, leads)),
        tracks.size ? h.p.class("release-note").children(count(tracks.size, "saved track")) : null,
        evidence
          ? h.p
              .class("release-note")
              .children(
                h.a
                  .attr("href", evidence)
                  .attr("target", "_blank")
                  .attr("rel", "noreferrer")
                  .children("Label credit from Bandcamp"),
              )
          : null,
        h.div.class("page-actions").children(
          ...links.map((link) => OpenIn(h, link)),
          remindersEnabled
            ? ReminderAction(h, {
                kind: url.includes(".bandcamp.com/track/") ? "track" : "album",
                title: album,
                url: safeLink(url),
              })
            : null,
        ),
      ),
      tracks.size ? Songs(h, input) : null,
      h.a
        .class("release-close")
        .attr("href", labelHref(label.name))
        .attr("aria-label", `Close ${album}`)
        .children(Icon(h, icons.close)),
    );
});

const ReleaseTile = Room.fragment(
  (h, { release, label, commaNames, index, open }: ReleaseInput & { readonly open: boolean }) =>
    CoverTile(h, {
      key: release.url,
      title: release.album,
      href: open ? labelHref(label.name) : labelHref(label.name, release.url),
      expanded: open,
      art: release.image,
      picture: h.div
        .class("release-cover")
        .style(open ? {} : coverName(index))
        .children(Cover(h, release.image, release.album)),
      credit: Credit(h, leadsOf(release, commaNames)),
      meta: meta(release.tracks.size > 0 && count(release.tracks.size, "saved track")),
    }),
);

export const LabelReleases = Room.fragment(
  (h, { label, open, commaNames, playback }: Shared & { readonly open: string | null }) =>
    Section(h, { title: "Releases", holds: "albums", note: "Pick a cover to see its songs" }, [
      TileGrid(
        h,
        [...label.releases.values()].flatMap((release, index) => {
          const input = { release, label, commaNames, playback, index };
          const isOpen = open !== null && release.links.includes(open);
          return [
            ReleaseTile(h, { ...input, open: isOpen }),
            isOpen ? ReleasePanel(h, input) : null,
          ];
        }),
        "thumbs",
      ),
    ]),
);
