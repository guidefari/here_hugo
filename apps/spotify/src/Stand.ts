import { ownerPlayback } from "./OwnerPlayerControls";
import { safeLink } from "./data";
import { heardNow, heardStatus, longestWord } from "./heard";
import { icons } from "./icons";
import { providerName } from "./provider";
import type { RecentRow } from "./recent-feed";
import { albumTarget, homeListHref, recordingHref } from "./route";
import { QueueButton } from "./OwnerPlayerControls";
import { ArtistCredit } from "./ArtistCredit";
import { MusicLink } from "./MusicLink";
import { albumCreditHref, namesFor } from "./credit-links";
import { Cover, Icon, Message, Room, number } from "./room";
import type { Model } from "./room";
import { stamp } from "./ListeningStatus";
import { CoverTile, TileGrid } from "./CoverTile";
import { AlbumGrid } from "./ListeningParts";
import "./listening-home.css";

const blank = "\u00a0";
const rotationShown = 7;

const Freshness = Room.fragment((h, m: typeof Model.Type) => {
  const last = m.listening?.health.lastSuccessAt ?? null;
  const delayed = last !== null && Date.now() - last >= 900_000;
  const waiting = m.listening ? "Waiting for the first sync" : "";
  return h.div.class(delayed ? "stand-sync is-delayed" : "stand-sync").children(
    h.p
      .attr("role", "status")
      .children(
        delayed ? h.strong.children("Sync delayed") : null,
        last === null ? waiting : `Log updated ${stamp(last)}`,
      ),
    h.button
      .class(m.checking ? "stand-refresh refreshing" : "stand-refresh")
      .attr("aria-label", "Refresh playback and listening history")
      .disabled(m.checking)
      .on("click", Message.ClickedRefresh())
      .children(Icon(h, icons.refresh)),
  );
});

const Week = Room.fragment((h, m: typeof Model.Type) => {
  const summary = m.rotation?.summary;
  if (!summary) {
    return h.ul
      .class("stand-week is-placeholder")
      .attr("aria-hidden", "true")
      .children(h.li.children(blank));
  }
  if (!summary.plays) {
    return null;
  }
  const days = m.rotation?.days ?? "7";
  const stat = (value: number, one: string, many: string) =>
    h.li.children(h.strong.children(number(value)), value === 1 ? one : many);
  return h.ul
    .class("stand-week")
    .attr("aria-label", `Last ${days} days`)
    .children(
      stat(summary.plays, "play", "plays"),
      stat(summary.artists, "artist", "artists"),
      stat(summary.albums, "album", "albums"),
      h.li.children(`in the last ${days} days`),
    );
});

export const Stand = Room.fragment(
  (h, input: { m: typeof Model.Type; rows: ReadonlyArray<RecentRow> }) => {
    const heard = heardNow(input.m, input.rows);
    const external = safeLink(heard.url);
    const recording = recordingHref(external);
    const provider = providerName(external);
    const playback = ownerPlayback(input.m);
    const album = albumTarget(heard.albumHref ?? "");
    const albumUrl =
      album?.service === "spotify" ? `https://open.spotify.com/album/${album.id}` : null;
    return h.section
      .class(`stand is-${heard.state}`)
      .attr("aria-labelledby", "stand-title")
      .children(
        h.a
          .class("cover-stack")
          .attr("href", "#/now")
          .attr("aria-label", "Open full screen")
          .children(
            Cover(
              h,
              heard.art,
              heard.state === "loading" ? "" : heard.album || heard.title,
              "screen",
            ),
          ),
        h.div
          .class("stand-notes")
          .attr("aria-live", "polite")
          .children(
            h.h2
              .id("stand-title")
              .class(
                !heard.title.trim().includes(" ") && heard.title.length > 9
                  ? "stand-title is-code"
                  : "stand-title",
              )
              .style({ "--letters": String(Math.max(10, longestWord(heard.title))) })
              .children(
                heard.state === "playing"
                  ? h.span.class("lamp").attr("aria-label", "Playing now")
                  : null,
                recording ? h.a.attr("href", recording).children(heard.title) : heard.title,
              ),
            heard.artist
              ? h.p
                  .class("stand-artist")
                  .children(
                    ArtistCredit(
                      h,
                      heard.artist,
                      heard.artistRefs,
                      namesFor(heard.spotify === true, input.m.creditNames),
                    ),
                  )
              : heard.state === "loading"
                ? h.p.class("stand-artist").attr("aria-hidden", "true").children(blank)
                : null,
            heard.album && heard.album !== heard.title
              ? h.p
                  .class("stand-album")
                  .children(
                    MusicLink(
                      h,
                      heard.album,
                      heard.albumHref ?? albumCreditHref(heard.artist, heard.album),
                    ),
                  )
              : heard.state === "loading"
                ? h.p.class("stand-album").attr("aria-hidden", "true").children(blank)
                : null,
            playback && albumUrl
              ? h.div.class("stand-actions").children(
                  h.button
                    .class("button")
                    .attr("type", "button")
                    .attr("aria-disabled", playback.ready ? undefined : "true")
                    .on("click", Message.OwnerPlay({ url: albumUrl }))
                    .children("Play album"),
                  QueueButton(h, {
                    url: albumUrl,
                    title: heard.album,
                    playback,
                    class: "button stand-queue",
                  }),
                )
              : null,
            external
              ? h.a
                  .class("button stand-open")
                  .attr("href", external)
                  .attr("target", "_blank")
                  .attr("rel", "noreferrer")
                  .children(`Open in ${provider ?? "player"}`, Icon(h, icons.open))
              : heard.state === "loading"
                ? h.span
                    .class("button stand-open is-placeholder")
                    .attr("aria-hidden", "true")
                    .children(blank)
                : null,
            h.p.class("stand-meta").children(heardStatus(heard)),
            Freshness(h, input.m),
          ),
        Week(h, input.m),
      );
  },
);

const WaitingRotation = Room.fragment((h) =>
  h.section
    .class("rotation is-waiting")
    .attr("aria-hidden", "true")
    .children(
      h.div
        .class("rotation-head")
        .children(h.h2.children("On rotation"), h.p.children("Most played albums, last 7 days")),
      TileGrid(
        h,
        Array.from({ length: rotationShown }, (_, index) =>
          CoverTile(h, {
            key: `rotation-waiting-${index}`,
            title: blank,
            href: null,
            art: null,
            slot: "tile",
            credit: blank,
            meta: blank,
          }),
        ),
        "feature",
      ),
    ),
);

export const Rotation = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.rotation;
  if (!page) {
    return WaitingRotation(h);
  }
  const albums = page.albums.slice(0, rotationShown);
  if (!albums.length) {
    return null;
  }
  return h.section
    .class("rotation")
    .attr("aria-labelledby", "rotation-title")
    .children(
      h.div.class("rotation-head").children(
        h.h2.id("rotation-title").children("On rotation"),
        h.p.children(`Most played albums, last ${page.days} days`),
        page.albums.length > 5
          ? h.a
              .class("divider-action")
              .attr("href", homeListHref("rotation"))
              .children(`See all ${number(page.albums.length)}`)
          : null,
      ),
      AlbumGrid(h, {
        items: albums,
        artwork: page.artwork,
        commaNames: m.creditNames,
        layout: "feature",
        playback: ownerPlayback(m),
      }),
    );
});
