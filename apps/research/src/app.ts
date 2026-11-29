import { Command, Component, Head, Renderer, Router, Subscription, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Option, Schema, Stream } from "effect";
import { Report } from "./report";
import { view } from "./view";
import { selectedCover } from "./moodboard/covers";
import { findWheel, tileId } from "./wheels/catalogue";
import { detailHeadingId, isFoundationsPath, selectionFromPath } from "./foundations/map";
import { foundationsTitle } from "./foundations/view";
import { locationHref } from "./routes";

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
  PressedWheelKey: { href: Schema.String },
  ClickedWheelView: { view: WheelView },
  ClickedWheelPhoto: { index: Schema.Number },
  PressedWheelPhotoKey: { index: Schema.Number },
  ToggledSources: { open: Schema.Boolean },
});
export const Message = ResearchAppMessage;
export type Message = typeof ResearchAppMessage.Type;
export const {
  ChangedLocation, ChangedQuery, ClickedContents,
  ChangedFoundationsQuery, ClickedClearFoundationsQuery,
  PressedCoverArrow, PressedWheelKey, ClickedWheelView, ClickedWheelPhoto, PressedWheelPhotoKey,
  ToggledSources,
} = ResearchAppMessage;

export class Navigate extends Command.Service<Navigate>()("Navigate", {
  args: { href: Schema.String },
}) {
  static readonly layer = this.toLayer(Effect.gen(function*() {
    const router = yield* Router.Router;
    return ({ href }) => router.navigate(href);
  }));
}

const focusCommand = (url: URL) => {
  if (isWheelPath(url.pathname)) {
    const id = Option.match(findWheel(url.pathname), {
      onNone: () => "atlas-title",
      onSome: tileId,
    });
    return HtmlCommand.focus(Renderer.ref<HTMLElement>(id), () => Component.noop, {
      preventScroll: false,
    });
  }
  if (isFoundationsPath(url.pathname) && url.hash === "" && selectionFromPath(url.pathname)._tag !== "Overview") {
    return HtmlCommand.focus(Renderer.ref<HTMLElement>(detailHeadingId), () => Component.noop);
  }
  const id = url.pathname.replace(/\/$/, "") === "/moodboard"
    ? selectedCover(url.hash.slice(1)).id
    : decodeURIComponent(url.hash.slice(1)) || "main-content";
  return HtmlCommand.focus(Renderer.ref<HTMLElement>(id), () => Component.noop);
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
    }).run(focusCommand(url));
  },
  update: {
    ChangedLocation: ($, { href }) => {
      const url = new URL(href, "https://research.guidefari.com");
      return $.evolve({
        path: url.pathname,
        query: "",
        anchor: url.hash.slice(1),
        contents: "Collapsed",
        wheelView: isWheelPath($.model.path) && isWheelPath(url.pathname) ? $.model.wheelView : "Auto",
        wheelPhoto: 0,
        sourcesOpen: false,
      }).run(focusCommand(url));
    },
    ChangedQuery: ($, { value }) => $.evolve({ query: value }),
    ChangedFoundationsQuery: ($, { value }) => $.evolve({ foundationsQuery: value }),
    ClickedClearFoundationsQuery: ($) => $.evolve({ foundationsQuery: "" }).run(
      HtmlCommand.focus(Html.ref(foundationsQueryId, "input"), () => Component.noop),
    ),
    ClickedContents: ($) => $.evolve({
      contents: $.model.contents === "Collapsed" ? "Expanded" : "Collapsed",
    }),
    PressedCoverArrow: ($, { href }) => $.run(Navigate.make({ href })),
    PressedWheelKey: ($, { href }) => $.run(Navigate.make({ href })),
    ClickedWheelView: ($, { view }) => $.evolve({ wheelView: view, wheelPhoto: 0 }),
    ClickedWheelPhoto: ($, { index }) => $.evolve({ wheelPhoto: index }),
    PressedWheelPhotoKey: ($, { index }) => $.evolve({ wheelPhoto: index }),
    ToggledSources: ($, { open }) => $.evolve({ sourcesOpen: open }),
  },
  subscriptions: () => [
    Subscription.make(
      "location",
      Stream.unwrap(Router.Router.use((router) => Effect.succeed(
        router.changes.pipe(Stream.map((location) => ChangedLocation({ href: locationHref(location) }))),
      ))),
    ),
  ],
  head: ({ model }) => [Head.title(pageTitle(model))],
  view: (h, model) => view(model, h).body,
});

export const ResearchApp = ResearchAppNoDeps.pipe(Component.provide(Navigate.layer));

function isWheelPath(path: string): boolean {
  return path === "/wheels" || path.startsWith("/wheels/");
}

function pageTitle(model: Model): string {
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
  const report = model.reports.find((entry) => `/reports/${entry.id}/` === `${model.path.replace(/\/$/, "")}/`);
  return `${report?.title ?? "Research library"} | Guide Fari Research`;
}
