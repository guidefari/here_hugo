import { Command } from "@effect/ui";
import { Effect, Match, Schema } from "effect";
import { broadcast, isSpotifyNow, remindersEnabled, safeLink } from "./data";
import type { PlaybackFeed } from "./data";
import {
  Room,
  Message,
  LoadNow,
  LoadListening,
  LoadTimeline,
  LoadAppleDay,
  LoadRotation,
  LoadForgotten,
  LoadRecentlySaved,
  LoadEveryForgotten,
  LoadOnThisDay,
  LoadRediscovery,
  LoadOwnerPlayer,
  RunOwnerPlayerAction,
  LoadRecording,
  LoadAlbum,
  LoadArtist,
  LoadCredit,
  LoadCreditNames,
  LoadLabels,
  LoadLabelDetail,
  LoadSaved,
  SaveLibraryTags,
  LoadEntities,
  WatchRoute,
  LoadArchive,
  LoadPage,
  LoadCatalogue,
  EditCatalogue,
  Clock,
  initial,
  Cover,
  Icon,
  number,
} from "./room";
import type { Model } from "./room";
import { Shelf } from "./Shelf";
import { coverUrl, pickArt } from "./cover-url";
import { featured, PublicShelf } from "./PublicShelf";
import { publicInitial } from "./playlists";
import { icons } from "./icons";
import { RecentView } from "./ListeningDashboard";
import { TimelineView } from "./TimelineView";
import { RecordingView } from "./RecordingView";
import { AlbumView } from "./AlbumView";
import { ArtistView } from "./ArtistView";
import { CreditView } from "./CreditView";
import { ForgottenView } from "./ForgottenView";
import { LabelsView } from "./LabelsView";
import { SavedView } from "./SavedView";
import { EntityView } from "./EntityView";
import { SideNav, SubTabs, TabBar, Utilities } from "./Navigation";
import { About } from "./About";
import { ArtistCredit } from "./ArtistCredit";
import { MusicLink } from "./MusicLink";
import { albumCreditHref, namesFor } from "./credit-links";
import { LogClock } from "./LogClock";
import {
  isEntityView,
  albumHref,
  albumTarget,
  artistTarget,
  creditTarget,
  knownRoute,
  localDay,
  labelName,
  labelRelease,
  forgottenYear,
  homeList,
  parseRoute,
  recordingId,
  routeHref,
  timelineDay,
} from "./route";
import { labelKey } from "../shared/labels";
import { spotifyTargetFromUrl } from "../shared/owner-player";
import { validDay } from "../shared/timeline";
import { ownerControlsEnabled, setOwnerControlsEnabled } from "./owner-player-client";
import { isReturning } from "./scroll-memory";
import { NowView } from "./NowView";
import { OwnerNotice, OwnerTransport } from "./OwnerTransport";
import { Playback } from "./Playback";
import { isSpotifyPlaylists, savedInitial } from "../../../packages/spotify-api/saved-library";
import type { SavedFilter } from "../../../packages/spotify-api/saved-library";
import { splitTags } from "./library-tags-client";

const ShowRecord = Command.make("room/ShowRecord", { args: {} }, () =>
  Effect.sync(() => {
    if (isReturning()) {
      return;
    }
    window.scrollTo({
      top: 0,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }),
);

const FocusMain = Command.make("room/FocusMain", { args: {} }, () =>
  Effect.sync(() => {
    document.querySelector<HTMLElement>("#app main")?.focus();
  }),
);

const FocusApple = Command.make("room/FocusApple", { args: {} }, () =>
  Effect.sync(() => {
    const block = document.querySelector<HTMLElement>("#apple-block");
    block?.scrollIntoView({ block: "start" });
    block?.focus();
  }),
);

const RevealRelease = Command.make("room/RevealRelease", { args: {} }, () =>
  Effect.callback<void>((resume) => {
    const reveal = () => {
      stop();
      if (!isReturning()) {
        document.querySelector("#open-release")?.scrollIntoView({ block: "nearest" });
      }
      resume(Effect.void);
    };
    const observer = new MutationObserver(reveal);
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(reveal);
    });
    function stop() {
      observer.disconnect();
      cancelAnimationFrame(frame);
    }
    observer.observe(document.body, { childList: true, subtree: true });
    return Effect.sync(stop);
  }),
);

const OpenMonth = Command.make("room/OpenMonth", { args: { href: Schema.String } }, ({ href }) =>
  Effect.sync(() => {
    location.hash = href;
  }),
);

const Stats = Room.fragment((h, m: typeof Model.Type) => {
  const a = m.archive;
  if (!a) {
    return h.div();
  }
  return h.section.class("stats").children(
    h.h2.children(Icon(h, icons.stats), "Listening history"),
    h.p.children(
      `${number(a.events)} Spotify events, including skips, across ${number(a.tracks)} tracks. ${number(a.hours)} hours listened.`,
    ),
    h.p.children(
      a.scrobbles === null
        ? "Last.fm import pending."
        : `${number(a.scrobbles)} Last.fm scrobbles, counted separately.`,
    ),
    ...a.years.map((y) =>
      h.button
        .on("click", Message.ChangedFilter({ filter: { ...initial, year: String(y.year) } }))
        .children(
          h.strong.children(String(y.year)),
          h.span.children(
            h.span.style({
              width: `${(100 * y.hours) / Math.max(1, ...a.years.map((v) => v.hours))}%`,
            }),
          ),
          `${number(y.hours)} hrs`,
        ),
    ),
    a.library
      ? h.p.children(
          `${number(a.library.matched)} of ${number(a.library.saved)} saved Spotify tracks appear in your history. ${number(a.library.playlists)} playlists hold ${number(a.library.entries)} entries.`,
        )
      : null,
    a.overlap
      ? h.p.children(
          `Spotify, Apple Music and TIDAL: ${number(a.overlap.entries)} saves across ${number(a.overlap.groups)} recording groups. ${number(a.overlap.shared)} appear on multiple services, including ${number(a.overlap.allThree)} on all three.`,
        )
      : null,
  );
});
const Broadcast = Room.fragment((h, m: typeof Model.Type) => {
  const track = m.now?.track;
  const loading = m.checking && !m.now;
  const failed = !loading && (!m.now || m.now.state === "disconnected");
  const pick = m.now?.state === "idle" ? featured(m.catalogue) : undefined;
  let title = track?.title ?? pick?.title ?? "Off air";
  let detail = track?.album ?? (pick ? "For deep work" : "Nothing playing right now.");
  if (loading) {
    title = "Tuning in…";
    detail = "Checking what’s playing on Spotify.";
  } else if (failed) {
    title = "Can’t connect";
    detail = "Playback is unavailable. Retrying in 30 seconds.";
  }
  const commaNames = namesFor(isSpotifyNow(m.now, track?.url), m.creditNames);
  const standIn = pick ? "Featured playlist" : "Guidefari’s listening room";
  const albumLink =
    track && detail === track.album
      ? (albumHref(track.albumRef) ?? albumCreditHref(track.artist, track.album))
      : null;
  const link = safeLink(track?.url ?? pick?.url ?? null);
  const artwork = pickArt(track?.artwork ?? pick?.artwork, track?.albumRef, track?.url);
  const wash = coverUrl(artwork, 640);
  return h.main.class("feature").children(
    wash ? h.img.key(wash).class("wash").attr("src", wash).attr("alt", "") : null,
    h.div.class("feature-inner").children(
      h.div.class("pressing").children(Cover(h, artwork ?? "/icon-512.png", title, "header")),
      h.div
        .class("notes")
        .attr("aria-live", "polite")
        .children(
          h.h1
            .class(title.length > 24 ? "long" : "")
            .attr("title", title)
            .children(title),
          h.span
            .class("artist")
            .children(
              track ? ArtistCredit(h, track.artist, track.artistRefs, commaNames) : standIn,
            ),
          h.p.class("album").children(MusicLink(h, detail, albumLink)),
          h.p.class("metadata").children(pick ? "Curated by Guidefari" : "Updates automatically"),
          h.div
            .class("actions")
            .children(
              link
                ? h.a
                    .class("open")
                    .attr("href", link)
                    .attr("target", "_blank")
                    .attr("rel", "noreferrer")
                    .children("Open in Spotify", Icon(h, icons.open))
                : null,
              failed
                ? h.button.class("open").on("click", Message.ClickedRefresh()).children("Try again")
                : null,
            ),
        ),
    ),
  );
});
const empty = { items: [], more: false };
const detailViews: ReadonlySet<typeof Model.Type.view> = new Set([
  "recording",
  "album",
  "artist",
  "credit",
]);
const listeningDays = (oldest: number, until: number) => {
  const days: Array<string> = [];
  const cursor = new Date(until);
  const stop = localDay(new Date(oldest));
  while (days.length < 10) {
    const day = localDay(cursor);
    days.push(day);
    if (day <= stop) {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return days;
};
const visibleView = (view: typeof Model.Type.view) =>
  view === "upcoming" && !remindersEnabled ? "recent" : view;
const sameSavedFilter = (a: typeof SavedFilter.Type, b: typeof SavedFilter.Type) =>
  a.service === b.service && a.kind === b.kind && a.q === b.q;
const canControl = (m: typeof Model.Type) =>
  !m.ownerPlayerBusy && m.ownerPlayer?.controlReady === true;
const spotifyPlaying = (now: typeof PlaybackFeed.Type) =>
  now.state === "playing" && isSpotifyNow(now, now.track?.url);
export const App = Room.make({
  init: ($) => {
    const route = parseRoute(location.hash, new Date());
    const day = timelineDay(location.hash, new Date());
    const id = route.view === "recording" ? recordingId(location.hash) : null;
    const target = route.view === "album" ? albumTarget(location.hash) : null;
    const artist = route.view === "artist" ? artistTarget(location.hash) : null;
    const credit = route.view === "credit" ? creditTarget(location.hash) : null;
    const initialLabel = labelName(location.hash);
    const ownerMode = ownerControlsEnabled();
    const start = $.set({
      view: visibleView(route.view),
      notFound: !knownRoute(location.hash),
      labelName: initialLabel,
      labelRelease: labelRelease(location.hash),
      labelQuery: "",
      labelLetter: "",
      labelPage: 0,
      labelSort: "count",
      labels: null,
      labelDirectory: null,
      labelDetails: {},
      labelDetailStatus: route.view === "labels" && initialLabel ? "loading" : "idle",
      labelsStatus: route.view === "labels" && !initialLabel ? "loading" : "idle",
      recordingId: id,
      recording: { status: id ? "loading" : "unavailable" },
      albumTarget: target,
      album: null,
      albumStatus: target ? "loading" : "unavailable",
      albumRequest: 0,
      artistTarget: artist,
      artist: null,
      artistStatus: artist ? "loading" : "unavailable",
      artistRequest: 0,
      creditTarget: credit,
      credit: null,
      creditStatus: credit ? "loading" : "unavailable",
      creditRequest: 0,
      creditNames: [],
      day,
      timeline: null,
      timelineStatus: "loading",
      appleSeen: {},
      month: route.month,
      entities: null,
      entitiesEarliest: null,
      entitiesLoading: isEntityView(route.view),
      entitiesError: false,
      listening: null,
      rotation: null,
      recentlySaved: null,
      recentlySavedKind: "albums",
      recentlySavedTurn: 0,
      forgotten: null,
      forgottenTurn: 0,
      forgottenYear: forgottenYear(location.hash),
      homeList: homeList(location.hash),
      everyForgotten: null,
      everyForgottenFailed: false,
      onThisDay: null,
      rediscovery: null,
      ownerMode,
      ownerPlayer: null,
      ownerPlayerStatus: ownerMode ? "loading" : "idle",
      ownerPlayerBusy: false,
      ownerPlayerError: null,
      ownerQueueNote: null,
      ownerQueueTitle: null,
      listeningLoading: true,
      listeningError: false,
      listeningAppend: false,
      saved: null,
      savedFilter: savedInitial,
      savedLoading: route.view === "saved",
      savedError: false,
      catalogue: null,
      catalogueLoading: route.view === "playlists" || !broadcast,
      catalogueBusy: false,
      catalogueError: null,
      catalogueAppend: false,
      publicFilter: publicInitial,
      now: null,
      checking: true,
      archive: null,
      access: broadcast ? "private" : "loading",
      filter: initial,
      page: empty,
      index: 0,
      status: "loading",
      stats: false,
      list: false,
    })
      .run(LoadNow.make({}))
      .run(LoadCreditNames.make({}))
      .run(LoadListening.make({ cursor: null, append: false }))
      .run(WatchRoute.make({}))
      .run(Clock.make({}));
    const withOwner = ownerMode ? start.run(LoadOwnerPlayer.make({})) : start;
    const withRotation = route.view === "recent" ? withOwner.run(LoadRotation.make({})) : withOwner;
    const shelved =
      route.view === "playlists" || !broadcast
        ? withRotation.run(
            LoadCatalogue.make({ filter: publicInitial, cursor: null, append: false }),
          )
        : withRotation;
    const ready = Match.value(route.view).pipe(
      Match.when("labels", () =>
        initialLabel
          ? shelved.run(LoadLabelDetail.make({ name: initialLabel }))
          : shelved.run(LoadLabels.make({})),
      ),
      Match.when("recording", () => (id ? shelved.run(LoadRecording.make({ id })) : shelved)),
      Match.when("album", () =>
        target ? shelved.run(LoadAlbum.make({ target, request: 0, offset: 0 })) : shelved,
      ),
      Match.when("artist", () =>
        artist ? shelved.run(LoadArtist.make({ target: artist, request: 0, offset: 0 })) : shelved,
      ),
      Match.when("credit", () =>
        credit ? shelved.run(LoadCredit.make({ target: credit, request: 0, offset: 0 })) : shelved,
      ),
      Match.when("timeline", () => shelved.run(LoadTimeline.make({ day, cursor: null }))),
      Match.when("saved", () =>
        shelved.run(LoadSaved.make({ filter: savedInitial, cursor: null, append: false })),
      ),
      Match.whenOr("artists", "albums", "tracks", (kind) =>
        shelved.run(LoadEntities.make({ kind, month: route.month, cursor: null, append: false })),
      ),
      Match.when("recent", () => {
        const home = shelved
          .run(LoadRecentlySaved.make({}))
          .run(LoadForgotten.make({}))
          .run(LoadOnThisDay.make({}));
        return homeList(location.hash) === "forgotten"
          ? home.run(LoadEveryForgotten.make({}))
          : home;
      }),
      Match.when("forgotten", () =>
        shelved
          .run(LoadEveryForgotten.make({}))
          .run(LoadOnThisDay.make({}))
          .run(LoadRediscovery.make({})),
      ),
      Match.whenOr("history", "playlists", "upcoming", "now", () => shelved),
      Match.exhaustive,
    );
    return broadcast ? ready : ready.run(LoadArchive.make({}));
  },
  update: {
    Navigated: ($, target) => {
      const { view, notFound, month, day, id, labelName, albumTarget, artistTarget } = target;
      const creditRequest = $.model.creditRequest + 1;
      const request = $.model.albumRequest + 1;
      const artistRequest = $.model.artistRequest + 1;
      const step = $.evolve({
        view: visibleView(view),
        notFound,
        month: detailViews.has(view) ? $.model.month : month,
        albumRequest: request,
        artistRequest,
        creditRequest,
      })
        .run(WatchRoute.make({}))
        .run(LoadAlbum.make({ target: null, request, offset: 0 }))
        .run(LoadArtist.make({ target: null, request: artistRequest, offset: 0 }))
        .run(LoadCredit.make({ target: null, request: creditRequest, offset: 0 }));
      const { saved, savedFilter, savedLoading, savedError, entities } = $.model;
      return Match.value(view).pipe(
        Match.when("artist", () => {
          const next = step
            .evolve({
              artistTarget,
              artist: null,
              artistStatus: artistTarget ? "loading" : "unavailable",
            })
            .run(ShowRecord.make({}).pipe(Command.asNoop))
            .run(FocusMain.make({}).pipe(Command.asNoop));
          return artistTarget
            ? next.run(LoadArtist.make({ target: artistTarget, request: artistRequest, offset: 0 }))
            : next;
        }),
        Match.when("credit", () => {
          const selected = target.creditTarget;
          const next = step
            .evolve({
              creditTarget: selected,
              credit: null,
              creditStatus: selected ? "loading" : "unavailable",
            })
            .run(ShowRecord.make({}).pipe(Command.asNoop))
            .run(FocusMain.make({}).pipe(Command.asNoop));
          return selected
            ? next.run(LoadCredit.make({ target: selected, request: creditRequest, offset: 0 }))
            : next;
        }),
        Match.when("album", () => {
          const next = step
            .evolve({
              albumTarget,
              album: null,
              albumStatus: albumTarget ? "loading" : "unavailable",
            })
            .run(ShowRecord.make({}).pipe(Command.asNoop))
            .run(FocusMain.make({}).pipe(Command.asNoop));
          return albumTarget
            ? next.run(LoadAlbum.make({ target: albumTarget, request, offset: 0 }))
            : next;
        }),
        Match.when("labels", () => {
          const { labelRelease } = target;
          const sameLabel = $.model.view === "labels" && $.model.labelName === labelName;
          const moved = step.evolve({ labelName, labelRelease });
          const next = labelRelease
            ? moved.run(RevealRelease.make({}).pipe(Command.asNoop))
            : sameLabel
              ? moved
              : moved.run(ShowRecord.make({}).pipe(Command.asNoop));
          if (labelName) {
            const key = labelKey(labelName);
            const hasDetail = !!$.model.labelDetails[key] || !!$.model.labels;
            if (!hasDetail) {
              return next
                .evolve({ labelDetailStatus: "loading" })
                .run(LoadLabelDetail.make({ name: labelName }));
            }
            const ready = next.evolve({ labelDetailStatus: "ready" });
            return sameLabel ? ready.viewTransition(["release"]) : ready;
          }
          if ($.model.labelsStatus === "idle" && !$.model.labelDirectory && !$.model.labels) {
            return next.evolve({ labelsStatus: "loading" }).run(LoadLabels.make({}));
          }
          return next;
        }),
        Match.when("forgotten", () => {
          const next = step.evolve({
            forgottenYear: target.forgottenYear,
            everyForgottenFailed: false,
          });
          const shown =
            $.model.view === "forgotten"
              ? next
              : next.run(ShowRecord.make({}).pipe(Command.asNoop));
          const withAlbums = $.model.everyForgotten
            ? shown
            : shown.run(LoadEveryForgotten.make({}));
          const withOtd = $.model.onThisDay ? withAlbums : withAlbums.run(LoadOnThisDay.make({}));
          return $.model.rediscovery ? withOtd : withOtd.run(LoadRediscovery.make({}));
        }),
        Match.when("recording", () => {
          const next = step
            .evolve({ recordingId: id, recording: { status: id ? "loading" : "unavailable" } })
            .run(ShowRecord.make({}).pipe(Command.asNoop));
          return id ? next.run(LoadRecording.make({ id })) : next;
        }),
        Match.when("timeline", () =>
          step
            .evolve({ day, timeline: null, timelineStatus: "loading" })
            .run(LoadTimeline.make({ day, cursor: null })),
        ),
        Match.when("saved", () =>
          saved || savedLoading || savedError || isSpotifyPlaylists(savedFilter)
            ? step
            : step
                .evolve({ savedLoading: true })
                .run(LoadSaved.make({ filter: savedFilter, cursor: null, append: false })),
        ),
        Match.whenOr("artists", "albums", "tracks", (kind) =>
          entities?.kind === kind && entities.month === month
            ? step
            : step
                .evolve({ entities: null, entitiesLoading: true, entitiesError: false })
                .run(LoadEntities.make({ kind, month, cursor: null, append: false })),
        ),
        Match.when("now", () => step.run(FocusMain.make({}).pipe(Command.asNoop))),
        Match.whenOr("recent", "history", "playlists", "upcoming", () => {
          const withRecentlySaved =
            view === "recent" && !$.model.recentlySaved
              ? step.run(LoadRecentlySaved.make({}))
              : step;
          const withForgotten =
            view === "recent" && !$.model.forgotten
              ? withRecentlySaved.run(LoadForgotten.make({}))
              : withRecentlySaved;
          const withRotation =
            view === "recent" && !$.model.rotation
              ? withForgotten.run(LoadRotation.make({}))
              : withForgotten;
          const withOnThisDay =
            view === "recent" && !$.model.onThisDay
              ? withRotation.run(LoadOnThisDay.make({}))
              : withRotation;
          const opened = view === "recent" ? target.homeList : null;
          const withList =
            opened === $.model.homeList
              ? withOnThisDay
              : withOnThisDay
                  .evolve({ homeList: opened, everyForgottenFailed: false })
                  .run(ShowRecord.make({}).pipe(Command.asNoop));
          let next =
            opened === "forgotten" && !$.model.everyForgotten
              ? withList.run(LoadEveryForgotten.make({}))
              : withList;
          if (view === "recent" && $.model.listening) {
            const page = $.model.listening;
            const oldest = page.recent.reduce(
              (low, play) => Math.min(low, play.playedAt),
              page.until,
            );
            const today = localDay(new Date(page.until));
            const wanted = listeningDays(oldest, page.until).filter(
              (day) => day === today || !(day in $.model.appleSeen),
            );
            if (wanted.length) {
              next = wanted.reduce(
                (acc, day) => acc.run(LoadAppleDay.make({ day })),
                next.evolve({
                  appleSeen: (seen) => ({
                    ...Object.fromEntries(wanted.map((day) => [day, seen[day] ?? []])),
                    ...seen,
                  }),
                }),
              );
            }
          }
          return view !== "playlists" || $.model.catalogue || $.model.catalogueLoading
            ? next
            : next
                .evolve({ catalogueLoading: true })
                .run(
                  LoadCatalogue.make({ filter: $.model.publicFilter, cursor: null, append: false }),
                );
        }),
        Match.exhaustive,
      );
    },
    LoadedLabels: ($, { labels }) => {
      const next = $.evolve({ labels, labelsStatus: "ready" });
      return $.model.view === "labels" && $.model.labelRelease
        ? next.run(RevealRelease.make({}).pipe(Command.asNoop))
        : next;
    },
    LoadedLabelDirectory: ($, { directory }) =>
      $.evolve({ labelDirectory: directory, labelsStatus: "ready" }),
    LoadedLabelDetail: ($, { key, detail }) => {
      const next = $.evolve({
        labelDetails: { ...$.model.labelDetails, [key]: detail },
        labelDetailStatus: "ready",
      });
      return $.model.view === "labels" && $.model.labelRelease
        ? next.run(RevealRelease.make({}).pipe(Command.asNoop))
        : next;
    },
    LabelDetailFailed: ($) => $.evolve({ labelDetailStatus: "failed" }),
    LabelsFailed: ($) => $.evolve({ labelsStatus: "failed" }),
    RetryLabels: ($) =>
      $.model.labelName
        ? $.evolve({ labelDetailStatus: "loading" }).run(
            LoadLabelDetail.make({ name: $.model.labelName }),
          )
        : $.evolve({ labelsStatus: "loading" }).run(LoadLabels.make({})),
    SearchedLabels: ($, { query }) => $.evolve({ labelQuery: query, labelPage: 0 }),
    LetteredLabels: ($, { letter }) => $.evolve({ labelLetter: letter, labelPage: 0 }),
    PagedLabels: ($, { page }) =>
      $.evolve({ labelPage: Math.max(0, page) }).run(ShowRecord.make({}).pipe(Command.asNoop)),
    SortedLabels: ($, { sort }) => $.evolve({ labelSort: sort, labelPage: 0 }),
    ReceivedRecording: ($, { id, recording }) =>
      $.model.view === "recording" && $.model.recordingId === id ? $.evolve({ recording }) : $,
    RetryRecording: ($) => {
      const id = $.model.recordingId;
      return id && $.model.view === "recording"
        ? $.evolve({ recording: { status: "loading" } }).run(LoadRecording.make({ id }))
        : $;
    },
    ReceivedArtist: ($, { target, request, offset, result }) => {
      const model = $.model;
      if (
        model.view !== "artist" ||
        model.artistTarget?.id !== target.id ||
        model.artistTarget.service !== target.service ||
        model.artistRequest !== request ||
        (offset !== 0 && model.artist?.nextOffset !== offset)
      ) {
        return $;
      }
      return Match.value(result).pipe(
        Match.when({ status: "changed" }, () => {
          const nextRequest = model.artistRequest + 1;
          return $.evolve({
            artist: null,
            artistStatus: "loading",
            artistRequest: nextRequest,
          }).run(LoadArtist.make({ target, request: nextRequest, offset: 0 }));
        }),
        Match.whenOr({ status: "unavailable" }, { status: "syncing" }, ({ status }) =>
          $.evolve({ artist: null, artistStatus: status }),
        ),
        Match.when({ status: "failed" }, () => $.evolve({ artistStatus: "failed" })),
        Match.when({ status: "ready" }, ({ page }) => {
          const next = $.evolve({
            artist: {
              ...page,
              items: [...(offset ? (model.artist?.items ?? []) : []), ...page.items],
            },
            artistStatus: "ready",
          });
          if (offset) {
            return next;
          }
          const named = { artist: page.name, album: null };
          return next
            .evolve({ creditTarget: named, credit: null, creditStatus: "loading" })
            .run(LoadCredit.make({ target: named, request: model.creditRequest, offset: 0 }));
        }),
        Match.exhaustive,
      );
    },
    MoreArtist: ($) => {
      const { artist, artistTarget, artistStatus, artistRequest, view } = $.model;
      if (
        view !== "artist" ||
        !artistTarget ||
        !artist ||
        artist.nextOffset === null ||
        artistStatus !== "ready"
      ) {
        return $;
      }
      return $.evolve({ artistStatus: "loading", artistRequest: artistRequest + 1 }).run(
        LoadArtist.make({
          target: artistTarget,
          request: artistRequest + 1,
          offset: artist.nextOffset,
          revision: artist.revision,
        }),
      );
    },
    RetryArtist: ($) => {
      const { artist, artistTarget, artistStatus, artistRequest, view } = $.model;
      if (view !== "artist" || !artistTarget || artistStatus === "loading") {
        return $;
      }
      const step = $.evolve({ artistStatus: "loading", artistRequest: artistRequest + 1 });
      const args = {
        target: artistTarget,
        request: artistRequest + 1,
        offset: artist?.nextOffset ?? 0,
      };
      return artist && artist.nextOffset !== null
        ? step.run(LoadArtist.make({ ...args, revision: artist.revision }))
        : step.run(LoadArtist.make(args));
    },
    LoadedCreditNames: ($, { names }) => $.evolve({ creditNames: names }),
    ReceivedCredit: ($, { target, request, offset, result }) => {
      const model = $.model;
      if (
        (model.view !== "credit" && model.view !== "artist") ||
        model.creditTarget?.artist !== target.artist ||
        model.creditTarget.album !== target.album ||
        model.creditRequest !== request ||
        (offset !== 0 && model.credit?.nextOffset !== offset)
      ) {
        return $;
      }
      return Match.value(result).pipe(
        Match.when({ status: "changed" }, () => {
          const nextRequest = model.creditRequest + 1;
          return $.evolve({
            credit: null,
            creditStatus: "loading",
            creditRequest: nextRequest,
          }).run(LoadCredit.make({ target, request: nextRequest, offset: 0 }));
        }),
        Match.whenOr({ status: "unavailable" }, { status: "syncing" }, ({ status }) =>
          $.evolve({ credit: null, creditStatus: status }),
        ),
        Match.when({ status: "failed" }, () => $.evolve({ creditStatus: "failed" })),
        Match.when({ status: "ready" }, ({ page }) =>
          $.evolve({
            credit: {
              ...page,
              items: [...(offset ? (model.credit?.items ?? []) : []), ...page.items],
            },
            creditStatus: "ready",
          }),
        ),
        Match.exhaustive,
      );
    },
    MoreCredit: ($) => {
      const { credit, creditTarget, creditStatus, creditRequest, view } = $.model;
      if (
        view !== "credit" ||
        !creditTarget ||
        !credit ||
        credit.nextOffset === null ||
        creditStatus !== "ready"
      ) {
        return $;
      }
      return $.evolve({ creditStatus: "loading", creditRequest: creditRequest + 1 }).run(
        LoadCredit.make({
          target: creditTarget,
          request: creditRequest + 1,
          offset: credit.nextOffset,
          revision: credit.revision,
        }),
      );
    },
    RetryCredit: ($) => {
      const { credit, creditTarget, creditStatus, creditRequest, view } = $.model;
      if (view !== "credit" || !creditTarget || creditStatus === "loading") {
        return $;
      }
      const step = $.evolve({ creditStatus: "loading", creditRequest: creditRequest + 1 });
      const args = {
        target: creditTarget,
        request: creditRequest + 1,
        offset: credit?.nextOffset ?? 0,
      };
      return credit && credit.nextOffset !== null
        ? step.run(LoadCredit.make({ ...args, revision: credit.revision }))
        : step.run(LoadCredit.make(args));
    },
    ReceivedAlbum: ($, { target, request, offset, result }) => {
      const model = $.model;
      if (
        model.view !== "album" ||
        model.albumTarget?.id !== target.id ||
        model.albumTarget.service !== target.service ||
        model.albumRequest !== request ||
        (offset !== 0 && model.album?.nextOffset !== offset)
      ) {
        return $;
      }
      return Match.value(result).pipe(
        Match.when({ status: "changed" }, () => {
          const nextRequest = model.albumRequest + 1;
          return $.evolve({
            album: null,
            albumStatus: "loading",
            albumRequest: nextRequest,
          }).run(LoadAlbum.make({ target, request: nextRequest, offset: 0 }));
        }),
        Match.whenOr({ status: "unavailable" }, { status: "syncing" }, ({ status }) =>
          $.evolve({ album: null, albumStatus: status }),
        ),
        Match.when({ status: "failed" }, () => $.evolve({ albumStatus: "failed" })),
        Match.when({ status: "ready" }, ({ page }) =>
          $.evolve({
            album: {
              ...page,
              items: [...(offset ? (model.album?.items ?? []) : []), ...page.items],
            },
            albumStatus: "ready",
          }),
        ),
        Match.exhaustive,
      );
    },
    MoreAlbum: ($) => {
      const { album, albumTarget, albumStatus, albumRequest, view } = $.model;
      if (
        view !== "album" ||
        !albumTarget ||
        !album ||
        album.nextOffset === null ||
        albumStatus !== "ready"
      ) {
        return $;
      }
      return $.evolve({ albumStatus: "loading", albumRequest: albumRequest + 1 }).run(
        LoadAlbum.make({
          target: albumTarget,
          request: albumRequest + 1,
          offset: album.nextOffset,
          revision: album.revision,
        }),
      );
    },
    RetryAlbum: ($) => {
      const { album, albumTarget, albumStatus, albumRequest, view } = $.model;
      if (view !== "album" || !albumTarget || albumStatus === "loading") {
        return $;
      }
      const step = $.evolve({ albumStatus: "loading", albumRequest: albumRequest + 1 });
      const args = {
        target: albumTarget,
        request: albumRequest + 1,
        offset: album?.nextOffset ?? 0,
      };
      return album && album.nextOffset !== null
        ? step.run(LoadAlbum.make({ ...args, revision: album.revision }))
        : step.run(LoadAlbum.make(args));
    },
    SelectedDay: ($, { day }) =>
      validDay(day)
        ? $.run(OpenMonth.make({ href: `#/timeline?day=${day}` }).pipe(Command.asNoop))
        : $,
    LoadedTimeline: ($, { page, cursor }) => {
      const { view, day, timeline } = $.model;
      if (view !== "timeline" || page.day !== day || (cursor && cursor !== timeline?.nextCursor)) {
        return $;
      }
      const combined =
        cursor && timeline
          ? {
              ...page,
              entries: [...timeline.entries, ...page.entries],
              artwork: { ...timeline.artwork, ...page.artwork },
            }
          : page;
      return $.evolve({ timeline: combined, timelineStatus: "ready" });
    },
    TimelineFailed: ($, { day }) =>
      $.model.day === day ? $.evolve({ timelineStatus: "failed" }) : $,
    MoreTimeline: ($) => {
      const { timeline, day, timelineStatus } = $.model;
      if (timelineStatus === "loading" || (timeline && !timeline.nextCursor)) {
        return $;
      }
      return $.evolve({ timelineStatus: "loading" }).run(
        LoadTimeline.make({ day, cursor: timeline?.nextCursor ?? null }),
      );
    },
    SelectedMonth: ($, { view, month }) =>
      $.run(OpenMonth.make({ href: routeHref(view, month) }).pipe(Command.asNoop)),
    LoadedEntities: ($, { page, append }) => {
      if ($.model.view !== page.kind || $.model.month !== page.month) {
        return $;
      }
      const previous = $.model.entities;
      const items =
        append && previous && previous.kind === page.kind && previous.month === page.month
          ? [...previous.items, ...page.items]
          : page.items;
      return $.evolve({
        entities: {
          ...page,
          items,
          artwork: append ? { ...previous?.artwork, ...page.artwork } : page.artwork,
        },
        entitiesEarliest: page.earliest,
        entitiesLoading: false,
        entitiesError: false,
      });
    },
    EntitiesFailed: ($, { kind, month }) =>
      $.model.view === kind && $.model.month === month
        ? $.evolve({ entitiesLoading: false, entitiesError: true })
        : $,
    MoreEntities: ($) => {
      const { entities, view, month } = $.model;
      if ($.model.entitiesLoading || !entities?.nextCursor || !isEntityView(view)) {
        return $;
      }
      return $.evolve({ entitiesLoading: true, entitiesError: false }).run(
        LoadEntities.make({ kind: view, month, cursor: entities.nextCursor, append: true }),
      );
    },
    RetryEntities: ($) => {
      const { entities, view, month } = $.model;
      if (!isEntityView(view)) {
        return $;
      }
      const append =
        entities !== null &&
        entities.nextCursor !== null &&
        entities.kind === view &&
        entities.month === month;
      return $.evolve({ entitiesLoading: true, entitiesError: false }).run(
        LoadEntities.make({
          kind: view,
          month,
          cursor: append ? entities.nextCursor : null,
          append,
        }),
      );
    },
    LoadedListening: ($, { page, append }) => {
      const previous = $.model.listening;
      const recent =
        append && previous
          ? [
              ...new Map(
                [...previous.recent, ...page.recent].map((play) => [
                  `${play.playedAt}:${play.uri}`,
                  play,
                ]),
              ).values(),
            ]
          : page.recent;
      const oldest = recent.reduce((low, play) => Math.min(low, play.playedAt), page.until);
      const today = localDay(new Date(page.until));
      const wanted =
        $.model.view === "recent"
          ? listeningDays(oldest, page.until).filter(
              (day) => day === today || !(day in $.model.appleSeen),
            )
          : [];
      const nextListening = {
        ...page,
        recent,
        artwork: append ? { ...previous?.artwork, ...page.artwork } : page.artwork,
      };
      const updated = wanted.length
        ? $.evolve({
            listening: nextListening,
            listeningLoading: false,
            listeningError: false,
            appleSeen: (seen) => ({
              ...Object.fromEntries(wanted.map((day) => [day, seen[day] ?? []])),
              ...seen,
            }),
          })
        : $.evolve({
            listening: nextListening,
            listeningLoading: false,
            listeningError: false,
          });
      return wanted.reduce((step, day) => step.run(LoadAppleDay.make({ day })), updated);
    },
    LoadedRotation: ($, { page }) => (page ? $.evolve({ rotation: page }) : $),
    LoadedRecentlySaved: ($, { page }) => $.evolve({ recentlySaved: page }),
    SwitchedRecentlySavedKind: ($, { kind }) =>
      $.model.recentlySavedKind === kind
        ? $
        : $.evolve({ recentlySavedKind: kind, recentlySavedTurn: 0 }),
    TurnedRecentlySaved: ($) => $.evolve({ recentlySavedTurn: (turn) => turn + 1 }),
    LoadedForgotten: ($, { page }) => $.evolve({ forgotten: page }),
    LoadedEveryForgotten: ($, { page }) =>
      $.evolve({ everyForgotten: page, everyForgottenFailed: page === null }),
    LoadedOnThisDay: ($, { page }) => (page ? $.evolve({ onThisDay: page }) : $),
    LoadedRediscovery: ($, { page }) => (page ? $.evolve({ rediscovery: page }) : $),
    ToggledOwnerMode: ($) => {
      const next = !$.model.ownerMode;
      setOwnerControlsEnabled(next);
      return next
        ? $.evolve({
            ownerMode: true,
            ownerPlayerStatus: "loading",
            ownerPlayerError: null,
          }).run(LoadOwnerPlayer.make({}))
        : $.evolve({
            ownerMode: false,
            ownerPlayer: null,
            ownerPlayerStatus: "idle",
            ownerPlayerBusy: false,
            ownerPlayerError: null,
          });
    },
    LoadedOwnerPlayer: ($, { status, state, error }) =>
      $.evolve({
        ownerPlayerStatus: status,
        ownerPlayer: state ?? $.model.ownerPlayer,
        ownerPlayerError: error,
      }),
    OwnerPlay: ($, { url }) => {
      if (!canControl($.model)) {
        return $;
      }
      const target = spotifyTargetFromUrl(url);
      const deviceId = $.model.ownerPlayer?.deviceId ?? undefined;
      const command =
        target?.uri && deviceId
          ? RunOwnerPlayerAction.make({ action: "play", uri: target.uri, deviceId })
          : target?.uri
            ? RunOwnerPlayerAction.make({ action: "play", uri: target.uri })
            : target?.contextUri && deviceId
              ? RunOwnerPlayerAction.make({
                  action: "play",
                  contextUri: target.contextUri,
                  deviceId,
                })
              : target?.contextUri
                ? RunOwnerPlayerAction.make({ action: "play", contextUri: target.contextUri })
                : deviceId
                  ? RunOwnerPlayerAction.make({ action: "play", deviceId })
                  : RunOwnerPlayerAction.make({ action: "play" });
      return $.evolve({ ownerPlayerBusy: true, ownerPlayerError: null, ownerQueueNote: null }).run(
        command,
      );
    },
    OwnerQueue: ($, { url, title }) => {
      const target = spotifyTargetFromUrl(url);
      if (!canControl($.model) || !target) {
        return $;
      }
      const deviceId = $.model.ownerPlayer?.deviceId;
      const request = { action: "queue", ...target } as const;
      return $.evolve({
        ownerPlayerBusy: true,
        ownerPlayerError: null,
        ownerQueueTitle: title,
        ownerQueueNote: `Adding ${title} to your queue…`,
      }).run(RunOwnerPlayerAction.make(deviceId ? { ...request, deviceId } : request));
    },
    DismissedOwnerError: ($) => $.evolve({ ownerPlayerError: null, ownerQueueNote: null }),
    OwnerPause: ($) => {
      if (!canControl($.model)) {
        return $;
      }
      return $.evolve({ ownerPlayerBusy: true, ownerPlayerError: null }).run(
        RunOwnerPlayerAction.make({ action: "pause" }),
      );
    },
    OwnerNext: ($) => {
      if (!canControl($.model)) {
        return $;
      }
      return $.evolve({ ownerPlayerBusy: true, ownerPlayerError: null }).run(
        RunOwnerPlayerAction.make({ action: "next" }),
      );
    },
    OwnerPrevious: ($) => {
      if (!canControl($.model)) {
        return $;
      }
      return $.evolve({ ownerPlayerBusy: true, ownerPlayerError: null }).run(
        RunOwnerPlayerAction.make({ action: "previous" }),
      );
    },
    OwnerTransfer: ($, { deviceId }) => {
      if (!canControl($.model) || !deviceId) {
        return $;
      }
      return $.evolve({ ownerPlayerBusy: true, ownerPlayerError: null }).run(
        RunOwnerPlayerAction.make({
          action: "transfer",
          deviceId,
          play: $.model.ownerPlayer?.isPlaying === true,
        }),
      );
    },
    OwnerActionFinished: ($, { result }) => {
      const title = $.model.ownerQueueTitle;
      const queued = result.queued ?? 0;
      const note =
        title === null
          ? null
          : result.ok
            ? `Added ${title} to your queue.`
            : queued > 0
              ? `Only ${queued} songs from ${title} were queued.`
              : null;
      const next = $.evolve({
        ownerQueueTitle: null,
        ownerQueueNote: note,
        ownerPlayerBusy: false,
        ownerPlayerError: result.ok ? null : (result.error ?? "unavailable"),
        ownerPlayerStatus: result.error === "denied" ? "denied" : $.model.ownerPlayerStatus,
      });
      return result.ok ? next.run(LoadNow.make({})).run(LoadOwnerPlayer.make({})) : next;
    },
    RetryEveryForgotten: ($) =>
      $.evolve({ everyForgottenFailed: false }).run(LoadEveryForgotten.make({})),
    TurnedForgotten: ($) => $.evolve({ forgottenTurn: (turn) => turn + 1 }),
    LoadedAppleDay: ($, { day, observations }) =>
      $.evolve({ appleSeen: (seen) => ({ ...seen, [day]: observations }) }),
    ListeningFailed: ($) => $.evolve({ listeningLoading: false, listeningError: true }),
    MoreListening: ($) => {
      if ($.model.listeningLoading || !$.model.listening?.nextCursor) {
        return $;
      }
      return $.evolve({ listeningLoading: true, listeningError: false, listeningAppend: true }).run(
        LoadListening.make({
          cursor: $.model.listening.nextCursor,
          append: true,
        }),
      );
    },
    RetryListening: ($) =>
      $.evolve({ listeningLoading: true, listeningError: false }).run(
        LoadListening.make({
          cursor: $.model.listeningAppend ? ($.model.listening?.nextCursor ?? null) : null,
          append: $.model.listeningAppend,
        }),
      ),
    ChangedSavedFilter: ($, { filter }) => {
      const playlists = isSpotifyPlaylists(filter);
      const { saved, savedFilter } = $.model;
      const sameList = savedFilter.service === filter.service && savedFilter.kind === filter.kind;
      const step = $.evolve({
        savedFilter: filter,
        saved: sameList && saved ? { ...saved, nextCursor: null } : null,
        savedLoading: !playlists,
        savedError: false,
        tagEditor: null,
      });
      return playlists ? step : step.run(LoadSaved.make({ filter, cursor: null, append: false }));
    },
    EditLibraryTags: ($, { target }) => {
      if (!$.model.ownerMode || $.model.tagEditor?.busy) {
        return $;
      }
      return $.evolve({
        tagEditor: {
          target,
          broad: target.assignment?.broad.join(", ") ?? "",
          sounds: target.assignment?.sounds.join(", ") ?? "",
          busy: false,
          error: null,
        },
      });
    },
    ChangeLibraryTagDraft: ($, { field, value }) => {
      const editor = $.model.tagEditor;
      return editor && !editor.busy
        ? $.evolve({ tagEditor: { ...editor, [field]: value, error: null } })
        : $;
    },
    CloseLibraryTagEditor: ($) => ($.model.tagEditor?.busy ? $ : $.evolve({ tagEditor: null })),
    SaveLibraryTagDraft: ($, { reset }) => {
      const editor = $.model.tagEditor;
      if (!$.model.ownerMode || !editor || editor.busy) {
        return $;
      }
      return $.evolve({ tagEditor: { ...editor, busy: true, error: null } }).run(
        SaveLibraryTags.make({
          edit: {
            key: editor.target.key,
            revision: editor.target.revision,
            tags: reset
              ? null
              : { broad: splitTags(editor.broad), sounds: splitTags(editor.sounds) },
          },
        }),
      );
    },
    LibraryTagsSaved: ($, { state }) => {
      const editor = $.model.tagEditor;
      if (!editor || editor.target.key !== state.key) {
        return $;
      }
      const saved = $.model.saved;
      const next = $.evolve({
        tagEditor: null,
        saved: saved
          ? {
              ...saved,
              items: saved.items.map((item) =>
                item.tags?.key === state.key ? { ...item, tags: state } : item,
              ),
            }
          : null,
        catalogue: $.model.catalogue
          ? {
              ...$.model.catalogue,
              playlists: $.model.catalogue.playlists.map((p) =>
                p.tags?.key === state.key ? { ...p, tags: state } : p,
              ),
            }
          : null,
      });
      if (!state.overridden && $.model.view === "saved") {
        return next.run(
          LoadSaved.make({ filter: $.model.savedFilter, cursor: null, append: false }),
        );
      }
      if (!state.overridden && $.model.view === "playlists") {
        return next.run(
          LoadCatalogue.make({ filter: $.model.publicFilter, cursor: null, append: false }),
        );
      }
      return next;
    },
    LibraryTagsFailed: ($, { key, message }) => {
      const editor = $.model.tagEditor;
      return editor?.target.key === key
        ? $.evolve({ tagEditor: { ...editor, busy: false, error: message } })
        : $;
    },
    LoadedSaved: ($, { page, filter, append }) => {
      if (!sameSavedFilter($.model.savedFilter, filter)) {
        return $;
      }
      const previous = append ? $.model.saved : null;
      return $.evolve({
        saved: {
          ...page,
          items: [...(previous?.items ?? []), ...page.items],
          artwork: { ...previous?.artwork, ...page.artwork },
        },
        savedLoading: false,
        savedError: false,
      });
    },
    SavedFailed: ($, { filter }) =>
      sameSavedFilter($.model.savedFilter, filter)
        ? $.evolve({ savedLoading: false, savedError: true })
        : $,
    MoreSaved: ($) => {
      const { saved, savedFilter, savedLoading, savedError } = $.model;
      if (!saved?.nextCursor || savedLoading || savedError) {
        return $;
      }
      return $.evolve({ savedLoading: true }).run(
        LoadSaved.make({ filter: savedFilter, cursor: saved.nextCursor, append: true }),
      );
    },
    RetrySaved: ($) => {
      const { saved, savedFilter, savedLoading } = $.model;
      if (savedLoading) {
        return $;
      }
      const cursor = saved?.nextCursor ?? null;
      return $.evolve({ savedLoading: true, savedError: false }).run(
        LoadSaved.make({ filter: savedFilter, cursor, append: cursor !== null }),
      );
    },
    ChangedPublicFilter: ($, { filter }) =>
      $.evolve({
        publicFilter: filter,
        catalogueLoading: true,
        catalogueError: null,
        catalogueAppend: false,
      }).run(LoadCatalogue.make({ filter, cursor: null, append: false })),
    LoadedCatalogue: ($, { page, append }) => {
      const previous = $.model.catalogue;
      const playlists =
        append && previous
          ? [...new Map([...previous.playlists, ...page.playlists].map((p) => [p.id, p])).values()]
          : page.playlists;
      return $.evolve({
        catalogue: { ...page, playlists },
        catalogueLoading: false,
        catalogueBusy: false,
        catalogueError: null,
      });
    },
    CatalogueFailed: ($, { message }) =>
      $.evolve({ catalogueLoading: false, catalogueBusy: false, catalogueError: message }),
    MorePlaylists: ($) => {
      if ($.model.catalogueLoading || $.model.catalogueError || !$.model.catalogue?.nextCursor) {
        return $;
      }
      return $.evolve({ catalogueLoading: true, catalogueAppend: true }).run(
        LoadCatalogue.make({
          filter: $.model.publicFilter,
          cursor: $.model.catalogue.nextCursor,
          append: true,
        }),
      );
    },
    RetryCatalogue: ($) =>
      $.evolve({ catalogueLoading: true, catalogueError: null }).run(
        LoadCatalogue.make({
          filter: $.model.publicFilter,
          cursor: $.model.catalogueAppend ? ($.model.catalogue?.nextCursor ?? null) : null,
          append: $.model.catalogueAppend,
        }),
      ),
    VisibilityChanged: ($, { id, visible }) => {
      const c = $.model.catalogue;
      if (!c?.editable || !c.token || $.model.catalogueBusy) {
        return $;
      }
      return $.evolve({ catalogueBusy: true, catalogueError: null }).run(
        EditCatalogue.make({
          path: "visibility",
          token: c.token,
          payload: { id, visible, revision: c.revision ?? 0 },
        }),
      );
    },
    PublishCatalogue: ($) => {
      const c = $.model.catalogue;
      if (!c?.editable || !c.token || $.model.catalogueBusy) {
        return $;
      }
      return $.evolve({ catalogueBusy: true, catalogueError: null }).run(
        EditCatalogue.make({
          path: "publish",
          token: c.token,
          payload: { revision: c.revision ?? 0 },
        }),
      );
    },
    CatalogueEdited: ($, { result }) => {
      const c = $.model.catalogue;
      return $.evolve({
        catalogue: c ? { ...c, ...result } : null,
        catalogueBusy: false,
        catalogueError: null,
      });
    },
    LoadedPlayback: ($, { data }) => {
      const { now, checking, ownerPlayer } = $.model;
      if (!checking && JSON.stringify(now) === JSON.stringify(data)) {
        return $;
      }
      const step = $.evolve({ now: data, checking: false });
      return ownerPlayer && now && data && spotifyPlaying(now) !== spotifyPlaying(data)
        ? step.evolve({ ownerPlayer: { ...ownerPlayer, isPlaying: spotifyPlaying(data) } })
        : step;
    },
    Ticked: ($) => {
      const step = $.run(LoadNow.make({})).run(Clock.make({}));
      if (
        $.model.listeningLoading ||
        $.model.listeningAppend ||
        ($.model.view !== "recent" && $.model.view !== "now") ||
        Date.now() - ($.model.listening?.until ?? 0) < 300_000
      ) {
        return step;
      }
      return step
        .evolve({ listeningLoading: true, listeningAppend: false })
        .run(LoadListening.make({ cursor: null, append: false }));
    },
    ClickedRefresh: ($) => {
      const step = $.evolve({
        checking: true,
        listeningLoading: true,
        listeningAppend: false,
        listeningError: false,
      })
        .run(LoadNow.make({}))
        .run(LoadListening.make({ cursor: null, append: false }));
      const { view, month } = $.model;
      if (view === "labels") {
        return step.evolve({ labelsStatus: "loading" }).run(LoadLabels.make({}));
      }
      const refreshed = isEntityView(view)
        ? step
            .evolve({ entitiesLoading: true, entitiesError: false })
            .run(LoadEntities.make({ kind: view, month, cursor: null, append: false }))
        : step;
      const ready =
        view === "timeline"
          ? refreshed
              .evolve({ timeline: null, timelineStatus: "loading" })
              .run(LoadTimeline.make({ day: $.model.day, cursor: null }))
          : refreshed;
      return broadcast ? ready : ready.run(LoadArchive.make({}));
    },
    ArchivePrivate: ($) => $.evolve({ archive: null, access: "private", page: empty }),
    ArchiveFailed: ($) => $.evolve({ archive: null, access: "failed", page: empty }),
    LoadedArchive: ($, { data }) =>
      $.evolve({ archive: data, access: "ready" }).run(LoadPage.make({ filter: $.model.filter })),
    ChangedFilter: ($, { filter }) => {
      const step = $.evolve({ filter, status: "loading", stats: false }).run(
        LoadPage.make({ filter }),
      );
      return $.model.stats ||
        (filter.offset !== $.model.filter.offset && filter.q === $.model.filter.q)
        ? step.run(ShowRecord.make({}).pipe(Command.asNoop))
        : step;
    },
    LoadedPage: ($, { page }) => $.evolve({ page, index: 0, status: "ready" }),
    PageFailed: ($) => $.evolve({ page: empty, status: "failed" }),
    SelectedRecord: ($, { index }) =>
      $.evolve({ index }).run(ShowRecord.make({}).pipe(Command.asNoop)),
    SteppedRecord: ($, { index }) => $.evolve({ index }),
    SkippedToContent: ($) => $.run(FocusMain.make({}).pipe(Command.asNoop)),
    JumpedToApple: ($) => $.run(FocusApple.make({}).pipe(Command.asNoop)),
    ToggledStats: ($) => $.evolve({ stats: (v) => !v }),
    ToggledList: ($) => $.evolve({ list: (v) => !v }),
  },
  view: (h, m) => {
    if (m.view === "now") {
      return h.div.key("now").children(NowView(h, m));
    }
    return h.div
      .key("room")
      .class("app")
      .children(
        h.button
          .class("skip-link")
          .attr("type", "button")
          .on("click", Message.SkippedToContent())
          .children("Skip to content"),
        h.aside
          .class("sidebar")
          .children(
            h.a.class("brand").attr("href", "/").children("Listening room"),
            SideNav(h, m),
            Utilities(h, m),
          ),
        h.div
          .class("chrome")
          .children(
            h.header
              .class("station")
              .children(
                h.a.class("brand").attr("href", "/").children("Listening room"),
                Utilities(h, m),
              ),
            h.div.class("station-sub").children(SubTabs(h, m), LogClock(h, m)),
          ),
        h.div.class("player").children(Playback(h, m), OwnerTransport(h, m), OwnerNotice(h, m)),
        TabBar(h, m),
        About(h, m),
        m.notFound
          ? h.p
              .class("route-notice")
              .attr("role", "status")
              .children("That page doesn’t exist. Showing Listening.")
          : null,
        (m.access === "ready" || m.access === "loading") && !m.stats ? Shelf(h, m) : null,
        m.archive && m.stats ? Stats(h, m) : null,
        m.access === "failed"
          ? h.button
              .class("empty")
              .on("click", Message.ClickedRefresh())
              .children("Archive unavailable. Try again")
          : null,
        m.access === "private" && !broadcast ? Broadcast(h, m) : null,
        m.access === "private" && m.view === "recent" ? RecentView(h, m) : null,
        m.access === "private" && m.view === "timeline" ? TimelineView(h, m) : null,
        m.access === "private" && m.view === "recording" ? RecordingView(h, m) : null,
        m.access === "private" && m.view === "album" ? AlbumView(h, m) : null,
        m.access === "private" && m.view === "artist" ? ArtistView(h, m) : null,
        m.access === "private" && m.view === "credit" ? CreditView(h, m) : null,
        m.access === "private" && m.view === "labels" ? LabelsView(h, m) : null,
        m.access === "private" && m.view === "history"
          ? h.main
              .key("history")
              .class("listening-home atlas")
              .attr("id", "listening-history")
              .attr("tabindex", "-1")
          : null,
        m.access === "private" && isEntityView(m.view) ? EntityView(h, m) : null,
        m.access === "private" && m.view === "forgotten" ? ForgottenView(h, m) : null,
        m.access === "private" && m.view === "saved" ? SavedView(h, m) : null,
        m.access === "private" && m.view === "playlists" ? PublicShelf(h, m) : null,
        m.view === "upcoming" ? h.div.key("upcoming").attr("id", "upcoming") : null,
      );
  },
});
