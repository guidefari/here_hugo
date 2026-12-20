import { Command, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { PublicFilter, CataloguePage, CatalogueEdit } from "./playlists";
import { readCatalogue, editCatalogue } from "./catalogue-client";
import { Effect, Schema } from "effect";
import {
  EntityKind,
  EntityPage,
  ListeningArchivePage,
} from "../../../packages/spotify-api/listening";
import { SavedFilter, SavedPage } from "../../../packages/spotify-api/saved-library";
import { readSavedPage } from "./saved-client";
import { readListeningPage } from "./listening-client";
import { View, labelName, parseRoute, recordingId, timelineDay } from "./route";
import { LabelLibrary } from "../shared/labels";
import { readLabels } from "./labels-client";
import { RecordingState, readRecording } from "./recording-client";
import { TimelinePage } from "../shared/timeline";
import { readEntityPage } from "./entities-client";
import {
  Archive,
  Filter,
  NowPlaying,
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
  labelName: Schema.NullOr(Schema.String),
  labelQuery: Schema.String,
  labelSort: LabelSort,
  labels: Schema.NullOr(LabelLibrary),
  labelsStatus: Schema.Literals(["idle", "loading", "ready", "failed"]),
  recordingId: Schema.NullOr(Schema.String),
  recording: RecordingState,
  day: Schema.String,
  timeline: Schema.NullOr(TimelinePage),
  timelineStatus: Schema.Literals(["loading", "ready", "failed"]),
  month: Schema.String,
  entities: Schema.NullOr(EntityPage),
  entitiesEarliest: Schema.NullOr(Schema.Int),
  entitiesLoading: Schema.Boolean,
  entitiesError: Schema.Boolean,
  listening: Schema.NullOr(ListeningArchivePage),
  listeningLoading: Schema.Boolean,
  listeningError: Schema.Boolean,
  listeningAppend: Schema.Boolean,
  saved: Schema.NullOr(SavedPage),
  savedFilter: SavedFilter,
  savedLoading: Schema.Boolean,
  savedError: Schema.Boolean,
  catalogue: Schema.NullOr(CataloguePage),
  catalogueLoading: Schema.Boolean,
  catalogueBusy: Schema.Boolean,
  catalogueError: Schema.NullOr(Schema.String),
  catalogueAppend: Schema.Boolean,
  publicFilter: PublicFilter,
  now: Schema.NullOr(NowPlaying),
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
    month: Schema.String,
    day: Schema.String,
    id: Schema.NullOr(Schema.String),
    labelName: Schema.NullOr(Schema.String),
  },
  LoadedLabels: { labels: LabelLibrary },
  LabelsFailed: {},
  RetryLabels: {},
  SearchedLabels: { query: Schema.String },
  SortedLabels: { sort: LabelSort },
  ReceivedRecording: { id: Schema.String, recording: RecordingState },
  RetryRecording: {},
  SelectedDay: { day: Schema.String },
  LoadedTimeline: { page: TimelinePage, cursor: Schema.NullOr(Schema.String) },
  TimelineFailed: { day: Schema.String },
  MoreTimeline: {},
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
  LoadedCatalogue: { page: CataloguePage, append: Schema.Boolean },
  CatalogueFailed: { message: Schema.String },
  MorePlaylists: {},
  RetryCatalogue: {},
  VisibilityChanged: { id: Schema.String, visible: Schema.Boolean },
  PublishCatalogue: {},
  CatalogueEdited: { result: CatalogueEdit },
  ChangedPublicFilter: { filter: PublicFilter },
  LoadedPlayback: { data: Schema.NullOr(NowPlaying) },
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
});
export const Room = Html.component({ name: "ListeningRoom", model: Model, message: Message });
export const LoadLabels = Command.make("room/LoadLabels", { args: {}, mode: "switch" }, () =>
  readLabels().pipe(
    Effect.match({
      onSuccess: (labels) => Message.LoadedLabels({ labels }),
      onFailure: () => Message.LabelsFailed(),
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
            day: timelineDay(location.hash, new Date()),
            id: recordingId(location.hash),
            labelName: labelName(location.hash),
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
export const Cover = Room.fragment((h, art: string | null, title: string, featured = false) =>
  h.span.class("sleeve").children(
    h.span.attr("aria-hidden", "true").children(title.slice(0, 1)),
    art
      ? h.img
          .key(art)
          .attr("src", art)
          .attr("alt", "")
          .attr("referrerpolicy", "no-referrer")
          .attr("decoding", "async")
          .attr("loading", featured ? "eager" : "lazy")
          .attr(
            "srcset",
            art.startsWith("https://i.scdn.co/image/ab67616d00001e02")
              ? `${art} 300w, ${art.replace("ab67616d00001e02", "ab67616d0000b273")} 640w`
              : undefined,
          )
          .attr("sizes", featured ? "(max-width:780px) 59vw, 390px" : "auto, 200px")
      : null,
  ),
);
