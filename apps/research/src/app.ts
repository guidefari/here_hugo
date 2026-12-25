import { Command, Component, Head, Renderer, Router, Subscription, UiSchema } from "effect/ui";
import type { HtmlKeyboard } from "effect/ui/html";
import { Html, HtmlCommand, HtmlSubscription } from "effect/ui/html";
import { Effect, Layer, Option, Schema, Stream } from "effect";
import { Report } from "./report";
import { readingPosition } from "./reader";
import { view } from "./view";
import { boardTitle } from "./e46/board";
import { selectedCover } from "./moodboard/covers";
import { findWheel, tileId } from "./wheels/catalogue";
import { detailHeadingId, isFoundationsPath, selectionFromPath } from "./foundations/map";
import { foundationsTitle } from "./foundations/view";
import { engineTitle, isEnginePath } from "./m54/parts";
import { locationHref } from "./routes";
import { rooms } from "./rooms";
import { indexEntries } from "./compass/entries";

export const foundationsQueryId = "foundations-query";
export const WheelView = Schema.Literals(["Auto", "Closeup", "OnCar"]);
export type WheelView = typeof WheelView.Type;

export const ResearchAppProps = Schema.Struct({
  reports: Schema.Array(Report),
  initialUrl: Schema.String,
});

export const ResearchAppModel = Schema.Struct({
  reports: Schema.Array(Report),
  path: Schema.String,
  query: Schema.String,
  anchor: Schema.String,
  contents: Schema.Literals(["Collapsed", "Expanded"]),
  wheelView: WheelView,
  wheelPhoto: Schema.Number,
  foundationsQuery: Schema.String,
  sourcesOpen: Schema.Boolean,
  indexOpen: Schema.Boolean,
  indexQuery: Schema.String,
});
export const Model = ResearchAppModel;
export type Model = typeof ResearchAppModel.Type;

export const ResearchAppMessage = UiSchema.TaggedEnum({
  ChangedLocation: { href: Schema.String },
  ChangedQuery: { value: Schema.String },
  ClickedContents: {},
  ChangedFoundationsQuery: { value: Schema.String },
  ClickedClearFoundationsQuery: {},
  PressedCoverArrow: { href: Schema.String },
  PressedChapterKey: { href: Schema.String },
  PressedWheelKey: { href: Schema.String },
  ClickedWheelView: { view: WheelView },
  ClickedWheelPhoto: { index: Schema.Number },
  PressedWheelPhotoKey: { index: Schema.Number },
  ToggledSources: { open: Schema.Boolean },
  OpenedIndex: {},
  ClosedIndex: {},
  ChangedIndexQuery: { value: Schema.String },
  PressedIndexEnter: {},
  PressedRoomKey: { href: Schema.String, reload: Schema.Boolean },
  PickedEnginePart: { href: Schema.String },
});
export const Message = ResearchAppMessage;
export type Message = typeof ResearchAppMessage.Type;
export const {
  ChangedLocation,
  ChangedQuery,
  ClickedContents,
  ChangedFoundationsQuery,
  ClickedClearFoundationsQuery,
  PressedCoverArrow,
  PressedChapterKey,
  PressedWheelKey,
  ClickedWheelView,
  ClickedWheelPhoto,
  PressedWheelPhotoKey,
  ToggledSources,
  OpenedIndex,
  ClosedIndex,
  ChangedIndexQuery,
  PressedIndexEnter,
  PressedRoomKey,
  PickedEnginePart,
} = ResearchAppMessage;

export class Navigate extends Command.Service<Navigate>()("Navigate", {
  args: { href: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const router = yield* Router.Router;
      return ({ href }) => router.navigate(href);
    }),
  );
}

export class Visit extends Command.Service<Visit>()("Visit", {
  args: { href: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ href }) => Effect.sync(() => window.location.assign(href))),
  );
}

export class ScrollToAnchor extends Command.Service<ScrollToAnchor>()("ScrollToAnchor", {
  args: { anchor: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ anchor }) =>
      Effect.sync(() => {
        document.getElementById(anchor)?.scrollIntoView({ block: "start", behavior: "instant" });
      }),
    ),
  );
}

const goTo = (href: string, reload: boolean) =>
  reload ? Visit.make({ href }) : Navigate.make({ href });

const findReport = (reports: ReadonlyArray<Report>, path: string): Report | undefined =>
  reports.find((entry) => `/reports/${entry.id}/` === `${path.replace(/\/$/, "")}/`);

const chapterShortcuts = (model: Model): ReadonlyArray<HtmlKeyboard.Shortcut<Message>> => {
  const report = findReport(model.reports, model.path);
  if (!report || report.chapters.length <= 1) {
    return [];
  }
  const { previous, next } = readingPosition(report, model.anchor);
  const rows: Array<HtmlKeyboard.Shortcut<Message>> = [];
  if (previous) {
    rows.push({
      key: "ArrowLeft",
      shift: false,
      message: PressedChapterKey({ href: `/reports/${report.id}/#${previous.slug}` }),
    });
  }
  if (next) {
    rows.push({
      key: "ArrowRight",
      shift: false,
      message: PressedChapterKey({ href: `/reports/${report.id}/#${next.slug}` }),
    });
  }
  return rows;
};

const roomShortcuts: ReadonlyArray<HtmlKeyboard.Sequence<Message>> = rooms.map(
  (room): HtmlKeyboard.Sequence<Message> => ({
    keys: ["g", room.key],
    message: PressedRoomKey({ href: room.href, reload: room.reload }),
  }),
);

const shortcutsFor = (model: Model) =>
  HtmlSubscription.keySequences(
    [
      { key: "/", message: OpenedIndex() },
      { key: "k", mod: true, whileTyping: true, message: OpenedIndex() },
      ...chapterShortcuts(model),
      ...roomShortcuts,
    ],
    { preventDefault: true },
  );

const focusCommand = (reports: ReadonlyArray<Report>, url: URL) => {
  if (url.pathname.replace(/\/$/, "") === "/e46") {
    return HtmlCommand.focus(Renderer.ref<HTMLElement>("main-content"), () => Component.noop);
  }
  if (isWheelPath(url.pathname)) {
    const id = Option.match(findWheel(url.pathname), {
      onNone: () => "atlas-title",
      onSome: tileId,
    });
    return HtmlCommand.focus(Renderer.ref<HTMLElement>(id), () => Component.noop, {
      preventScroll: false,
    });
  }
  if (
    isFoundationsPath(url.pathname) &&
    url.hash === "" &&
    selectionFromPath(url.pathname)._tag !== "Overview"
  ) {
    return HtmlCommand.focus(Renderer.ref<HTMLElement>(detailHeadingId), () => Component.noop);
  }
  const report = findReport(reports, url.pathname);
  if (report) {
    const id = decodeURIComponent(url.hash.slice(1)) || "reading-overview";
    return HtmlCommand.focus(Renderer.ref<HTMLElement>(id), () => Component.noop, {
      preventScroll: true,
    });
  }
  const id =
    url.pathname.replace(/\/$/, "") === "/moodboard"
      ? selectedCover(url.hash.slice(1)).id
      : decodeURIComponent(url.hash.slice(1)) || "main-content";
  return HtmlCommand.focus(Renderer.ref<HTMLElement>(id), () => Component.noop);
};

const reportScrollCommand = (reports: ReadonlyArray<Report>, url: URL) => {
  const report = findReport(reports, url.pathname);
  if (!report) {
    return undefined;
  }
  const anchor = decodeURIComponent(url.hash.slice(1));
  const { chapter } = readingPosition(report, anchor);
  if (chapter && anchor !== "" && anchor !== chapter.slug) {
    return ScrollToAnchor.make({ anchor });
  }
  return HtmlCommand.scrollIntoView(Renderer.ref<HTMLElement>("page-top"), () => Component.noop, {
    block: "start",
    behavior: "instant",
  });
};

export const ResearchAppNoDeps = Html.component({
  name: "ResearchApp",
  props: ResearchAppProps,
  model: ResearchAppModel,
  message: ResearchAppMessage,
}).make({
  init: ($) => {
    const url = new URL($.props.initialUrl, "https://research.guidefari.com");
    return $.set({
      reports: $.props.reports,
      path: url.pathname,
      query: "",
      anchor: url.hash.slice(1),
      contents: "Collapsed",
      wheelView: "Auto",
      wheelPhoto: 0,
      foundationsQuery: "",
      sourcesOpen: false,
      indexOpen: url.hash === "#index",
      indexQuery: "",
    }).run(focusCommand($.props.reports, url));
  },
  update: {
    ChangedLocation: ($, { href }) => {
      const url = new URL(href, "https://research.guidefari.com");
      const scroll = reportScrollCommand($.model.reports, url);
      const next = $.evolve({
        path: url.pathname,
        query: "",
        anchor: url.hash.slice(1),
        contents: "Collapsed",
        wheelView:
          isWheelPath($.model.path) && isWheelPath(url.pathname) ? $.model.wheelView : "Auto",
        wheelPhoto: 0,
        sourcesOpen: false,
        indexOpen: url.hash === "#index",
        indexQuery: "",
      });
      const focus = focusCommand($.model.reports, url);
      return scroll ? next.run(focus, scroll) : next.run(focus);
    },
    ChangedQuery: ($, { value }) => $.evolve({ query: value }),
    ChangedFoundationsQuery: ($, { value }) => $.evolve({ foundationsQuery: value }),
    ClickedClearFoundationsQuery: ($) =>
      $.evolve({ foundationsQuery: "" }).run(
        HtmlCommand.focus(Html.ref(foundationsQueryId, "input"), () => Component.noop),
      ),
    ClickedContents: ($) =>
      $.evolve({
        contents: $.model.contents === "Collapsed" ? "Expanded" : "Collapsed",
      }),
    PressedCoverArrow: ($, { href }) => $.run(Navigate.make({ href })),
    PressedChapterKey: ($, { href }) => $.run(Navigate.make({ href })),
    PressedWheelKey: ($, { href }) => $.run(Navigate.make({ href })),
    ClickedWheelView: ($, { view }) => $.evolve({ wheelView: view, wheelPhoto: 0 }),
    ClickedWheelPhoto: ($, { index }) => $.evolve({ wheelPhoto: index }),
    PressedWheelPhotoKey: ($, { index }) => $.evolve({ wheelPhoto: index }),
    ToggledSources: ($, { open }) => $.evolve({ sourcesOpen: open }),
    OpenedIndex: ($) => $.evolve({ indexOpen: true, indexQuery: "" }),
    ClosedIndex: ($) => $.evolve({ indexOpen: false }),
    ChangedIndexQuery: ($, { value }) => $.evolve({ indexQuery: value }),
    PressedIndexEnter: ($) => {
      const [first] = indexEntries($.model.reports, $.model.indexQuery);
      return first
        ? $.evolve({ indexOpen: false }).run(goTo(first.href, first.reload))
        : $.evolve({});
    },
    PressedRoomKey: ($, { href, reload }) => $.evolve({ indexOpen: false }).run(goTo(href, reload)),
    PickedEnginePart: ($, { href }) => $.run(Navigate.make({ href })),
  },
  subscriptions: ({ model }) => [
    shortcutsFor(model),
    Subscription.make(
      "location",
      Stream.unwrap(
        Router.Router.use((router) =>
          Effect.succeed(
            router.changes.pipe(
              Stream.map((location) => ChangedLocation({ href: locationHref(location) })),
            ),
          ),
        ),
      ),
    ),
  ],
  head: ({ model }) => [Head.title(pageTitle(model))],
  view: (h, model) => view(model, h).body,
});

export const ResearchApp = ResearchAppNoDeps.pipe(
  Component.provide(Layer.mergeAll(Navigate.layer, Visit.layer, ScrollToAnchor.layer)),
);

function isWheelPath(path: string): boolean {
  return path === "/wheels" || path.startsWith("/wheels/");
}

function pageTitle(model: Model): string {
  if (model.path.replace(/\/$/, "") === "/e46") {
    return boardTitle;
  }
  if (isEnginePath(model.path)) {
    return engineTitle(model.path);
  }
  if (isWheelPath(model.path)) {
    return Option.match(findWheel(model.path), {
      onNone: () => "The wheel atlas | Guide Fari Research",
      onSome: (wheel) => `BMW ${wheel.name} | Guide Fari Research`,
    });
  }
  if (model.path.replace(/\/$/, "") === "/moodboard") {
    return "Judging books by their covers (jk jk)";
  }
  if (isFoundationsPath(model.path)) {
    return foundationsTitle(model.path);
  }
  const report = model.reports.find(
    (entry) => `/reports/${entry.id}/` === `${model.path.replace(/\/$/, "")}/`,
  );
  return `${report?.title ?? "Research library"} | Guide Fari Research`;
}
