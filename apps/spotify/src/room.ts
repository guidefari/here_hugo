import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { PublicFilter, CataloguePage, CatalogueEdit } from "./playlists";
import { readCatalogue, editCatalogue } from "./catalogue-client";
import { Effect, Schema } from "effect";
import {
  EntityKind,
  EntityPage,
  ForgottenPage,
  ListeningArchivePage,
  ListeningPage,
} from "../../../packages/spotify-api/listening";
import { SavedFilter, SavedPage } from "../../../packages/spotify-api/saved-library";
import { readSavedPage } from "./saved-client";
import { LibraryTagEditor, saveLibraryTags } from "./library-tags-client";
import { TagEdit, TagState } from "../../../packages/spotify-api/library-tags";
import { readListeningPage } from "./listening-client";
import {
  View,
  albumTarget,
  artistTarget,
  creditTarget,
  knownRoute,
  labelName,
  labelRelease,
  forgottenYear,
  homeList,
  HomeList,
  parseRoute,
  recordingId,
  timelineDay,
} from "./route";
import { coverSet, coverUrl } from "./cover-url";
import { AlbumTarget, LibraryAlbumPage } from "../shared/library-album";
import { AlbumResult, AlbumStatus, readAlbum } from "./album-client";
import { ArtistTarget, LibraryArtistPage } from "../shared/library-artist";
import { ArtistResult, ArtistStatus, readArtist } from "./artist-client";
import { CreditTarget, LibraryCreditPage } from "../shared/library-credit";
import { CreditResult, CreditStatus, readCredit } from "./credit-client";
import { loadCreditNames } from "./credit-names-client";
import { LabelDirectory, LabelLibrary, labelKey } from "../shared/labels";
import { OnThisDayPage } from "../shared/on-this-day";
import { OwnerPlayerState, PlayerActionResponse, PlayerErrorCode } from "../shared/owner-player";
import { RecentlySavedPage } from "../shared/recently-saved";
import { RediscoveryPage } from "../shared/rediscovery";
import { readLabelDetail, readLabelDirectory } from "./labels-client";
import { readOwnerPlayer, sendOwnerPlayerAction } from "./owner-player-client";
import { RecordingState, readRecording } from "./recording-client";
import { Observation, TimelinePage } from "../shared/timeline";
import { readEntityPage } from "./entities-client";
import {
  Archive,
  Filter,
  PlaybackFeed,
  Page,
  broadcast,
  explore,
  readArchive,
  readNowPlaying,
} from "./data";

export const initial: typeof Filter.Type = { q: "", year: "", sort: "top", offset: 0 };
const LabelSort = Schema.Literals(["count", "name"]);
export const Model = Schema.Struct({
  view: View,
  notFound: Schema.Boolean,
  labelName: Schema.NullOr(Schema.String),
  labelRelease: Schema.NullOr(Schema.String),
  labelQuery: Schema.String,
  labelLetter: Schema.String,
  labelPage: Schema.Int,
  labelSort: LabelSort,
  labels: Schema.NullOr(LabelLibrary),
  labelDirectory: Schema.NullOr(LabelDirectory),
  labelDetails: Schema.Record(Schema.String, LabelLibrary),
  labelDetailStatus: Schema.Literals(["idle", "loading", "ready", "failed"]),
  labelsStatus: Schema.Literals(["idle", "loading", "ready", "failed"]),
  recordingId: Schema.NullOr(Schema.String),
  recording: RecordingState,
  albumTarget: Schema.NullOr(AlbumTarget),
  album: Schema.NullOr(LibraryAlbumPage),
  albumStatus: AlbumStatus,
  albumRequest: Schema.Int,
  artistTarget: Schema.NullOr(ArtistTarget),
  artist: Schema.NullOr(LibraryArtistPage),
  artistStatus: ArtistStatus,
  artistRequest: Schema.Int,
  creditTarget: Schema.NullOr(CreditTarget),
  credit: Schema.NullOr(LibraryCreditPage),
  creditStatus: CreditStatus,
  creditRequest: Schema.Int,
  creditNames: Schema.Array(Schema.String),
  day: Schema.String,
  timeline: Schema.NullOr(TimelinePage),
  timelineStatus: Schema.Literals(["loading", "ready", "failed"]),
  appleSeen: Schema.Record(Schema.String, Schema.Array(Observation)),
  month: Schema.String,
  entities: Schema.NullOr(EntityPage),
  entitiesEarliest: Schema.NullOr(Schema.Int),
  entitiesLoading: Schema.Boolean,
  entitiesError: Schema.Boolean,
  listening: Schema.NullOr(ListeningArchivePage),
  rotation: Schema.NullOr(ListeningPage),
  recentlySaved: Schema.NullOr(RecentlySavedPage),
  recentlySavedKind: Schema.Literals(["albums", "artists"]),
  recentlySavedTurn: Schema.Int,
  forgotten: Schema.NullOr(ForgottenPage),
  forgottenTurn: Schema.Int,
  forgottenYear: Schema.NullOr(Schema.String),
  homeList: Schema.NullOr(HomeList),
  everyForgotten: Schema.NullOr(ForgottenPage),
  everyForgottenFailed: Schema.Boolean,
  onThisDay: Schema.NullOr(OnThisDayPage),
  rediscovery: Schema.NullOr(RediscoveryPage),
  ownerMode: Schema.Boolean,
  ownerPlayer: Schema.NullOr(OwnerPlayerState),
  ownerPlayerStatus: Schema.Literals(["idle", "loading", "ready", "denied", "failed"]),
  ownerPlayerBusy: Schema.Boolean,
  ownerPlayerError: Schema.NullOr(PlayerErrorCode),
  ownerQueueNote: Schema.NullOr(Schema.String),
  ownerQueueTitle: Schema.NullOr(Schema.String),
  listeningLoading: Schema.Boolean,
  listeningError: Schema.Boolean,
  listeningAppend: Schema.Boolean,
  saved: Schema.NullOr(SavedPage),
  savedFilter: SavedFilter,
  savedLoading: Schema.Boolean,
  savedError: Schema.Boolean,
  tagEditor: Schema.optionalKey(Schema.NullOr(LibraryTagEditor)),
  catalogue: Schema.NullOr(CataloguePage),
  catalogueLoading: Schema.Boolean,
  catalogueBusy: Schema.Boolean,
  catalogueError: Schema.NullOr(Schema.String),
  catalogueAppend: Schema.Boolean,
  publicFilter: PublicFilter,
  now: Schema.NullOr(PlaybackFeed),
  checking: Schema.Boolean,
  archive: Schema.NullOr(Archive),
  access: Schema.Literals(["loading", "private", "ready", "failed"]),
  filter: Filter,
  page: Page,
  index: Schema.Int,
  status: Schema.Literals(["loading", "ready", "failed"]),
  stats: Schema.Boolean,
  list: Schema.Boolean,
});
export const Message = UiSchema.TaggedEnum({
  Navigated: {
    view: View,
    notFound: Schema.Boolean,
    month: Schema.String,
    day: Schema.String,
    id: Schema.NullOr(Schema.String),
    labelName: Schema.NullOr(Schema.String),
    labelRelease: Schema.NullOr(Schema.String),
    forgottenYear: Schema.NullOr(Schema.String),
    homeList: Schema.NullOr(HomeList),
    albumTarget: Schema.NullOr(AlbumTarget),
    artistTarget: Schema.NullOr(ArtistTarget),
    creditTarget: Schema.NullOr(CreditTarget),
  },
  LoadedCreditNames: { names: Schema.Array(Schema.String) },
  ReceivedCredit: {
    target: CreditTarget,
    request: Schema.Int,
    offset: Schema.Int,
    result: CreditResult,
  },
  MoreCredit: {},
  RetryCredit: {},
  ReceivedArtist: {
    target: ArtistTarget,
    request: Schema.Int,
    offset: Schema.Int,
    result: ArtistResult,
  },
  MoreArtist: {},
  RetryArtist: {},
  ReceivedAlbum: {
    target: AlbumTarget,
    request: Schema.Int,
    offset: Schema.Int,
    result: AlbumResult,
  },
  MoreAlbum: {},
  RetryAlbum: {},
  LoadedLabels: { labels: LabelLibrary },
  LoadedLabelDirectory: { directory: LabelDirectory },
  LoadedLabelDetail: { key: Schema.String, detail: LabelLibrary },
  LabelDetailFailed: { key: Schema.String },
  LabelsFailed: {},
  RetryLabels: {},
  SearchedLabels: { query: Schema.String },
  LetteredLabels: { letter: Schema.String },
  PagedLabels: { page: Schema.Int },
  SortedLabels: { sort: LabelSort },
  ReceivedRecording: { id: Schema.String, recording: RecordingState },
  RetryRecording: {},
  SelectedDay: { day: Schema.String },
  LoadedTimeline: { page: TimelinePage, cursor: Schema.NullOr(Schema.String) },
  TimelineFailed: { day: Schema.String },
  MoreTimeline: {},
  LoadedRecentlySaved: { page: RecentlySavedPage },
  SwitchedRecentlySavedKind: { kind: Schema.Literals(["albums", "artists"]) },
  TurnedRecentlySaved: {},
  LoadedForgotten: { page: ForgottenPage },
  TurnedForgotten: {},
  LoadedEveryForgotten: { page: Schema.NullOr(ForgottenPage) },
  LoadedOnThisDay: { page: Schema.NullOr(OnThisDayPage) },
  LoadedRediscovery: { page: Schema.NullOr(RediscoveryPage) },
  ToggledOwnerMode: {},
  LoadedOwnerPlayer: {
    status: Schema.Literals(["ready", "denied", "failed"]),
    state: Schema.NullOr(OwnerPlayerState),
    error: Schema.NullOr(PlayerErrorCode),
  },
  OwnerPlay: { url: Schema.NullOr(Schema.String) },
  DismissedOwnerError: {},
  OwnerPause: {},
  OwnerNext: {},
  OwnerQueue: { url: Schema.String, title: Schema.String },
  OwnerPrevious: {},
  OwnerTransfer: { deviceId: Schema.String },
  OwnerActionFinished: { result: PlayerActionResponse },
  RetryEveryForgotten: {},
  LoadedRotation: { page: Schema.NullOr(ListeningPage) },
  LoadedAppleDay: { day: Schema.String, observations: Schema.Array(Observation) },
  LoadedEntities: { page: EntityPage, append: Schema.Boolean },
  EntitiesFailed: { kind: EntityKind, month: Schema.String },
  SelectedMonth: { view: EntityKind, month: Schema.String },
  MoreEntities: {},
  RetryEntities: {},
  LoadedListening: { page: ListeningArchivePage, append: Schema.Boolean },
  ListeningFailed: {},
  MoreListening: {},
  RetryListening: {},
  ChangedSavedFilter: { filter: SavedFilter },
  LoadedSaved: { page: SavedPage, filter: SavedFilter, append: Schema.Boolean },
  SavedFailed: { filter: SavedFilter },
  MoreSaved: {},
  RetrySaved: {},
  EditLibraryTags: { target: TagState },
  ChangeLibraryTagDraft: { field: Schema.Literals(["broad", "sounds"]), value: Schema.String },
  CloseLibraryTagEditor: {},
  SaveLibraryTagDraft: { reset: Schema.Boolean },
  LibraryTagsSaved: { state: TagState },
  LibraryTagsFailed: { key: Schema.String, message: Schema.String },
  LoadedCatalogue: { page: CataloguePage, append: Schema.Boolean },
  CatalogueFailed: { message: Schema.String },
  MorePlaylists: {},
  RetryCatalogue: {},
  VisibilityChanged: { id: Schema.String, visible: Schema.Boolean },
  PublishCatalogue: {},
  CatalogueEdited: { result: CatalogueEdit },
  ChangedPublicFilter: { filter: PublicFilter },
  LoadedPlayback: { data: Schema.NullOr(PlaybackFeed) },
  LoadedArchive: { data: Archive },
  ArchivePrivate: {},
  ArchiveFailed: {},
  Ticked: {},
  ClickedRefresh: {},
  ChangedFilter: { filter: Filter },
  LoadedPage: { page: Page },
  PageFailed: {},
  SelectedRecord: { index: Schema.Int },
  SteppedRecord: { index: Schema.Int },
  ToggledStats: {},
  ToggledList: {},
  SkippedToContent: {},
  JumpedToApple: {},
});
export const Room = Html.component({ name: "ListeningRoom", model: Model, message: Message });
export const LoadArtist = Command.make(
  "room/LoadArtist",
  {
    args: {
      target: Schema.NullOr(ArtistTarget),
      request: Schema.Int,
      offset: Schema.Int,
      revision: Schema.optionalKey(LibraryArtistPage.fields.revision),
    },
    mode: "switch",
  },
  ({ target, request, offset, revision }) =>
    Effect.gen(function* () {
      if (!target) {
        return Component.noop;
      }
      return yield* readArtist(target, offset, undefined, revision).pipe(
        Effect.match({
          onSuccess: (result) => Message.ReceivedArtist({ target, request, offset, result }),
          onFailure: () =>
            Message.ReceivedArtist({ target, request, offset, result: { status: "failed" } }),
        }),
      );
    }),
);
export const LoadCreditNames = Command.make("room/LoadCreditNames", { args: {} }, () =>
  Effect.promise(loadCreditNames).pipe(Effect.map((names) => Message.LoadedCreditNames({ names }))),
);
export const LoadCredit = Command.make(
  "room/LoadCredit",
  {
    args: {
      target: Schema.NullOr(CreditTarget),
      request: Schema.Int,
      offset: Schema.Int,
      revision: Schema.optionalKey(LibraryCreditPage.fields.revision),
    },
    mode: "switch",
  },
  ({ target, request, offset, revision }) =>
    Effect.gen(function* () {
      if (!target) {
        return Component.noop;
      }
      return yield* readCredit(target, offset, undefined, revision).pipe(
        Effect.match({
          onSuccess: (result) => Message.ReceivedCredit({ target, request, offset, result }),
          onFailure: () =>
            Message.ReceivedCredit({ target, request, offset, result: { status: "failed" } }),
        }),
      );
    }),
);
export const LoadAlbum = Command.make(
  "room/LoadAlbum",
  {
    args: {
      target: Schema.NullOr(AlbumTarget),
      request: Schema.Int,
      offset: Schema.Int,
      revision: Schema.optionalKey(LibraryAlbumPage.fields.revision),
    },
    mode: "switch",
  },
  ({ target, request, offset, revision }) =>
    Effect.gen(function* () {
      if (!target) {
        return Component.noop;
      }
      return yield* readAlbum(target, offset, undefined, revision).pipe(
        Effect.match({
          onSuccess: (result) => Message.ReceivedAlbum({ target, request, offset, result }),
          onFailure: () =>
            Message.ReceivedAlbum({ target, request, offset, result: { status: "failed" } }),
        }),
      );
    }),
);
export const LoadLabels = Command.make("room/LoadLabels", { args: {}, mode: "switch" }, () =>
  readLabelDirectory().pipe(
    Effect.match({
      onSuccess: (directory) => Message.LoadedLabelDirectory({ directory }),
      onFailure: () => Message.LabelsFailed(),
    }),
  ),
);
export const LoadLabelDetail = Command.make(
  "room/LoadLabelDetail",
  { args: { name: Schema.String }, mode: "switch" },
  ({ name }) =>
    readLabelDetail(name).pipe(
      Effect.match({
        onSuccess: (detail) => Message.LoadedLabelDetail({ key: labelKey(name), detail }),
        onFailure: () => Message.LabelDetailFailed({ key: labelKey(name) }),
      }),
    ),
);
export const LoadRecording = Command.make(
  "room/LoadRecording",
  { args: { id: Schema.String }, mode: "switch" },
  ({ id }) =>
    readRecording(id).pipe(
      Effect.match({
        onSuccess: (recording) => Message.ReceivedRecording({ id, recording }),
        onFailure: () => Message.ReceivedRecording({ id, recording: { status: "failed" } }),
      }),
    ),
);
export const LoadRotation = Command.make("room/LoadRotation", { args: {}, mode: "switch" }, () =>
  Effect.tryPromise(async (signal) => {
    const response = await fetch("/api/listening?days=7", {
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    });
    if (!response.ok) {
      throw Error("Rotation unavailable");
    }
    return Schema.decodeUnknownSync(ListeningPage)(await response.json());
  }).pipe(
    Effect.match({
      onSuccess: (page) => Message.LoadedRotation({ page }),
      onFailure: () => Message.LoadedRotation({ page: null }),
    }),
  ),
);
const readForgotten = (query: string) =>
  Effect.tryPromise(async (signal) => {
    const response = await fetch(`/api/listening/forgotten${query}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    });
    if (!response.ok) {
      throw Error("Forgotten albums unavailable");
    }
    return Schema.decodeUnknownSync(ForgottenPage)(await response.json());
  });
export const LoadEveryForgotten = Command.make(
  "room/LoadEveryForgotten",
  { args: {}, mode: "switch" },
  () =>
    readForgotten("?list=all").pipe(
      Effect.match({
        onSuccess: (page) => Message.LoadedEveryForgotten({ page }),
        onFailure: () => Message.LoadedEveryForgotten({ page: null }),
      }),
    ),
);
export const LoadRecentlySaved = Command.make(
  "room/LoadRecentlySaved",
  { args: {}, mode: "switch" },
  () =>
    Effect.tryPromise(async (signal) => {
      const response = await fetch("/api/listening/recently-saved", {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      });
      if (!response.ok) {
        throw Error("Recently saved unavailable");
      }
      return Schema.decodeUnknownSync(RecentlySavedPage)(await response.json());
    }).pipe(
      Effect.match({
        onSuccess: (page) => Message.LoadedRecentlySaved({ page }),
        onFailure: () =>
          Message.LoadedRecentlySaved({ page: { windowDays: 90, albums: [], artists: [] } }),
      }),
    ),
);
export const LoadForgotten = Command.make("room/LoadForgotten", { args: {}, mode: "switch" }, () =>
  readForgotten("").pipe(
    Effect.match({
      onSuccess: (page) => Message.LoadedForgotten({ page }),
      onFailure: () => Message.LoadedForgotten({ page: { albums: [] } }),
    }),
  ),
);
export const LoadOnThisDay = Command.make("room/LoadOnThisDay", { args: {}, mode: "switch" }, () =>
  Effect.tryPromise(async (signal) => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const now = new Date();
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const response = await fetch(
      `/api/listening/on-this-day?${new URLSearchParams({ day, zone })}`,
      { signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) },
    );
    if (!response.ok) {
      throw Error("On this day unavailable");
    }
    return Schema.decodeUnknownSync(OnThisDayPage)(await response.json());
  }).pipe(
    Effect.match({
      onSuccess: (page) => Message.LoadedOnThisDay({ page }),
      onFailure: () => Message.LoadedOnThisDay({ page: null }),
    }),
  ),
);
export const LoadRediscovery = Command.make(
  "room/LoadRediscovery",
  { args: {}, mode: "switch" },
  () =>
    Effect.tryPromise(async (signal) => {
      const response = await fetch("/api/listening/rediscovery", {
        signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
      });
      if (!response.ok) {
        throw Error("Rediscovery unavailable");
      }
      return Schema.decodeUnknownSync(RediscoveryPage)(await response.json());
    }).pipe(
      Effect.match({
        onSuccess: (page) => Message.LoadedRediscovery({ page }),
        onFailure: () => Message.LoadedRediscovery({ page: null }),
      }),
    ),
);
export const LoadOwnerPlayer = Command.make(
  "room/LoadOwnerPlayer",
  { args: {}, mode: "switch" },
  () =>
    readOwnerPlayer().pipe(
      Effect.map((result) =>
        result.status === "ready"
          ? Message.LoadedOwnerPlayer({ status: "ready", state: result.state, error: null })
          : Message.LoadedOwnerPlayer({
              status: result.status,
              state: null,
              error: result.status === "failed" ? (result.error ?? null) : null,
            }),
      ),
    ),
);
interface OwnerActionPayload {
  uri?: string;
  contextUri?: string;
  deviceId?: string;
  play?: boolean;
}

export const RunOwnerPlayerAction = Command.make(
  "room/RunOwnerPlayerAction",
  {
    args: {
      action: Schema.Literals(["play", "pause", "next", "previous", "transfer", "queue"]),
      uri: Schema.optionalKey(Schema.String),
      contextUri: Schema.optionalKey(Schema.String),
      deviceId: Schema.optionalKey(Schema.String),
      play: Schema.optionalKey(Schema.Boolean),
    },
  },
  ({ action, uri, contextUri, deviceId, play }) =>
    Effect.gen(function* () {
      const payload: OwnerActionPayload = {};
      if (uri !== undefined) {
        payload.uri = uri;
      }
      if (contextUri !== undefined) {
        payload.contextUri = contextUri;
      }
      if (deviceId !== undefined) {
        payload.deviceId = deviceId;
      }
      if (play !== undefined) {
        payload.play = play;
      }
      const result = yield* sendOwnerPlayerAction(action, payload);
      if (result.ok) {
        yield* Effect.sleep("600 millis");
      }
      return Message.OwnerActionFinished({ result });
    }),
);
export const LoadAppleDay = Command.make(
  "room/LoadAppleDay",
  { args: { day: Schema.String } },
  ({ day }) =>
    Effect.tryPromise(async (signal) => {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const observations: Array<typeof Observation.Type> = [];
      let cursor: string | null = null;
      for (let page = 0; page < 4; page++) {
        const params = new URLSearchParams({ day, zone });
        if (cursor) {
          params.set("cursor", cursor);
        }
        const response = await fetch(`/api/listening/timeline?${params}`, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
        });
        if (!response.ok) {
          throw Error("Timeline unavailable");
        }
        const result = Schema.decodeUnknownSync(TimelinePage)(await response.json());
        for (const entry of result.entries) {
          if (entry.kind === "observation") {
            observations.push(entry);
          }
        }
        cursor = result.nextCursor;
        if (!cursor) {
          break;
        }
      }
      return observations;
    }).pipe(
      Effect.match({
        onSuccess: (observations) => Message.LoadedAppleDay({ day, observations }),
        onFailure: () => Message.LoadedAppleDay({ day, observations: [] }),
      }),
    ),
);
export const LoadTimeline = Command.make(
  "room/LoadTimeline",
  { args: { day: Schema.String, cursor: Schema.NullOr(Schema.String) }, mode: "switch" },
  ({ day, cursor }) =>
    Effect.tryPromise(async (signal) => {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const params = new URLSearchParams({ day, zone });
      if (cursor) {
        params.set("cursor", cursor);
      }
      const response = await fetch(`/api/listening/timeline?${params}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
        cache: "no-store",
      });
      if (!response.ok) {
        throw Error("Timeline unavailable");
      }
      const page = Schema.decodeUnknownSync(TimelinePage)(await response.json());
      if (page.day !== day || page.zone !== zone) {
        throw Error("Unexpected timeline day");
      }
      return page;
    }).pipe(
      Effect.match({
        onSuccess: (page) => Message.LoadedTimeline({ page, cursor }),
        onFailure: () => Message.TimelineFailed({ day }),
      }),
    ),
);
export const LoadListening = Command.make(
  "room/LoadListening",
  {
    args: { cursor: Schema.NullOr(Schema.String), append: Schema.Boolean },
    mode: "switch",
  },
  ({ cursor, append }) =>
    Effect.scoped(
      Effect.flatMap(Effect.abortSignal, (signal) => readListeningPage(cursor, signal)),
    ).pipe(
      Effect.match({
        onSuccess: (page) => Message.LoadedListening({ page, append }),
        onFailure: () => Message.ListeningFailed(),
      }),
    ),
);
export const LoadSaved = Command.make(
  "room/LoadSaved",
  {
    args: { filter: SavedFilter, cursor: Schema.NullOr(Schema.String), append: Schema.Boolean },
    mode: "switch",
  },
  ({ filter, cursor, append }) =>
    Effect.scoped(
      Effect.flatMap(Effect.abortSignal, (signal) => readSavedPage(filter, cursor, signal)),
    ).pipe(
      Effect.delay(filter.q && !append ? "180 millis" : 0),
      Effect.match({
        onSuccess: (page) => Message.LoadedSaved({ page, filter, append }),
        onFailure: () => Message.SavedFailed({ filter }),
      }),
    ),
);
export const SaveLibraryTags = Command.make(
  "room/SaveLibraryTags",
  { args: { edit: TagEdit } },
  ({ edit }) =>
    saveLibraryTags(edit).pipe(
      Effect.match({
        onSuccess: (state) => Message.LibraryTagsSaved({ state }),
        onFailure: (error) => {
          const messages = {
            denied: "Sign in through Owner controls, then retry. Your tags have not changed.",
            conflict:
              "These tags changed elsewhere. Close the editor and reload Saved before retrying.",
            invalid: "Use up to 12 broad genres and 24 sounds, each under 80 characters.",
            unavailable:
              "Tags could not be saved. Reload to check whether the save completed before retrying.",
            transport:
              "The connection failed. Reload to check whether the save completed before retrying.",
            decoding:
              "The save response could not be read. Reload to check the stored tags before retrying.",
          };
          return Message.LibraryTagsFailed({ key: edit.key, message: messages[error.reason] });
        },
      }),
    ),
);
export const LoadEntities = Command.make(
  "room/LoadEntities",
  {
    args: {
      kind: EntityKind,
      month: Schema.String,
      cursor: Schema.NullOr(Schema.String),
      append: Schema.Boolean,
    },
    mode: "switch",
  },
  ({ kind, month, cursor, append }) =>
    Effect.scoped(
      Effect.flatMap(Effect.abortSignal, (signal) => readEntityPage(kind, month, cursor, signal)),
    ).pipe(
      Effect.match({
        onSuccess: (page) => Message.LoadedEntities({ page, append }),
        onFailure: () => Message.EntitiesFailed({ kind, month }),
      }),
    ),
);
export const WatchRoute = Command.make("room/WatchRoute", { args: {}, mode: "switch" }, () =>
  Effect.callback<ReturnType<typeof Message.Navigated>>((resume) => {
    const changed = () => {
      cleanup();
      const route = parseRoute(location.hash, new Date());
      resume(
        Effect.succeed(
          Message.Navigated({
            ...route,
            notFound: !knownRoute(location.hash),
            day: timelineDay(location.hash, new Date()),
            id: recordingId(location.hash),
            labelName: labelName(location.hash),
            labelRelease: labelRelease(location.hash),
            forgottenYear: forgottenYear(location.hash),
            homeList: homeList(location.hash),
            albumTarget: albumTarget(location.hash),
            artistTarget: artistTarget(location.hash),
            creditTarget: creditTarget(location.hash),
          }),
        ),
      );
    };
    function cleanup() {
      window.removeEventListener("hashchange", changed);
    }
    window.addEventListener("hashchange", changed);
    return Effect.sync(cleanup);
  }),
);
export const LoadCatalogue = Command.make(
  "room/LoadCatalogue",
  {
    args: { filter: PublicFilter, cursor: Schema.NullOr(Schema.String), append: Schema.Boolean },
    mode: "switch",
  },
  ({ filter, cursor, append }) =>
    Effect.tryPromise((signal) => readCatalogue(filter, cursor, signal)).pipe(
      Effect.match({
        onSuccess: (page) => Message.LoadedCatalogue({ page, append }),
        onFailure: () =>
          Message.CatalogueFailed({
            message: "Couldn’t load playlists. Retry, or reset filters if the catalogue changed.",
          }),
      }),
    ),
);
export const EditCatalogue = Command.make(
  "room/EditCatalogue",
  {
    args: {
      path: Schema.Literals(["visibility", "publish"]),
      payload: Schema.Unknown,
      token: Schema.String,
    },
  },
  ({ path, payload, token }) =>
    Effect.tryPromise((signal) => editCatalogue(path, payload, token, signal)).pipe(
      Effect.match({
        onSuccess: (result) => Message.CatalogueEdited({ result }),
        onFailure: () =>
          Message.CatalogueFailed({
            message:
              "Couldn’t confirm the change. Refresh to check your draft and public shelf before retrying.",
          }),
      }),
    ),
);
export const LoadNow = Command.make("room/LoadNow", { args: {}, mode: "switch" }, () =>
  Effect.tryPromise(readNowPlaying).pipe(
    Effect.match({
      onSuccess: (data) => Message.LoadedPlayback({ data }),
      onFailure: () => Message.LoadedPlayback({ data: null }),
    }),
  ),
);
const visibleTick = Effect.callback<void>((resume) => {
  const tick = () => {
    if (!document.hidden) {
      cleanup();
      resume(Effect.void);
    }
  };
  const timer = window.setTimeout(tick, 30_000);
  document.addEventListener("visibilitychange", tick);
  function cleanup() {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", tick);
  }
  return Effect.sync(cleanup);
});
export const Clock = Command.make("room/Clock", { args: {}, mode: "switch" }, () =>
  (broadcast ? visibleTick : Effect.sleep("30 seconds")).pipe(Effect.as(Message.Ticked())),
);
export const LoadArchive = Command.make("room/LoadArchive", { args: {}, mode: "switch" }, () =>
  Effect.tryPromise(readArchive).pipe(
    Effect.match({
      onSuccess: (result) =>
        result.status === "private"
          ? Message.ArchivePrivate()
          : Message.LoadedArchive({ data: result.data }),
      onFailure: () => Message.ArchiveFailed(),
    }),
  ),
);
export const LoadPage = Command.make(
  "room/LoadPage",
  { args: { filter: Filter }, mode: "switch" },
  ({ filter }) =>
    Effect.tryPromise((signal) => explore(filter, signal)).pipe(
      Effect.delay(filter.q ? "180 millis" : 0),
      Effect.match({
        onSuccess: (page) => Message.LoadedPage({ page }),
        onFailure: () => Message.PageFailed(),
      }),
    ),
);
export const number = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
export const date = (s: string) =>
  new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const Icon = Room.fragment((h, path: string) =>
  h.svg.attr("viewBox", "0 0 24 24").attr("aria-hidden", "true").children(h.path.attr("d", path)),
);
const coverSlots = {
  nav: { sizes: "44px", lead: false },
  row: { sizes: "auto, 52px", lead: false },
  rack: { sizes: "auto, 135px", lead: false },
  tile: { sizes: "auto, (max-width: 650px) 45vw, 200px", lead: false },
  behind: { sizes: "auto, (max-width: 650px) 112px, 280px", lead: false },
  header: { sizes: "(max-width: 650px) 112px, 280px", lead: true },
  screen: { sizes: "(max-width: 780px) 92vw, 60vw", lead: true },
} as const;
export type CoverSlot = keyof typeof coverSlots;

export const CoverImage = Room.fragment((h, src: string, slot: CoverSlot) => {
  const { sizes, lead } = coverSlots[slot];
  const set = coverSet(src);
  return h.img
    .key(src)
    .attr("loading", lead ? "eager" : "lazy")
    .attr("fetchpriority", lead ? "high" : undefined)
    .attr("decoding", "async")
    .attr("referrerpolicy", "no-referrer")
    .attr("alt", "")
    .attr("sizes", set ? sizes : undefined)
    .attr("srcset", set)
    .attr("src", src);
});

export const Cover = Room.fragment(
  (h, art: string | null, title: string, slot: CoverSlot = "tile") => {
    const src = coverUrl(art, coverSlots[slot].lead ? 640 : 300);
    return h.span
      .class("sleeve")
      .children(
        h.span.attr("aria-hidden", "true").children(title.slice(0, 1)),
        src ? CoverImage(h, src, slot) : null,
      );
  },
);
