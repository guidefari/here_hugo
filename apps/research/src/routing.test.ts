import { Router } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlPlay } from "@effect/ui/html/testing";
import { Locator, TestHost } from "@effect/ui/testing";
import { Effect, Layer } from "effect";
import { describe, test } from "vitest";
import { ResearchApp } from "./app";
import { locationHref, ResearchRoutes } from "./routes";
import { covers } from "./moodboard/covers";

const htmlHost = Layer.succeed(Html.Host, {
  focus: () => {},
  blur: () => {},
  scrollIntoView: () => {},
  measure: () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }),
  select: () => {},
  requestSubmit: () => false,
  showPicker: () => false,
});

describe("Research runtime routing", () => {
  test("initial hashes, hash navigation, and history restore update the moodboard", () => {
    const history = Router.memoryHistory("/moodboard/#cover-4");
    return Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const router = yield* Router.Router;
      const play = yield* HtmlPlay.make(ResearchApp, { reports: [], initialUrl: locationHref(router.location()) });
      yield* play.expect(HtmlLocator.role("heading", { level: 2, name: "Stubborn Attachments" })).toExist();
      yield* router.navigate("/moodboard/#cover-9");
      yield* play.expect(HtmlLocator.role("heading", { level: 2, name: "The Big Score" })).toExist();
      yield* router.back;
      yield* play.expect(HtmlLocator.role("heading", { level: 2, name: "Stubborn Attachments" })).toExist();
    }).pipe(Effect.provide(Layer.mergeAll(
      TestHost.layer(),
      htmlHost,
      Router.memory({ routes: ResearchRoutes, history }),
    )))));
  });

  test("keyboard commands navigate through the real router subscription", () =>
    Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const play = yield* HtmlPlay.make(ResearchApp, { reports: [], initialUrl: "/moodboard/" });
      yield* play.keydown(Locator.attr("class", "cover-room"), "ArrowLeft");
      yield* play.expect(HtmlLocator.role("heading", { level: 2, name: "The Origins of Efficiency" })).toExist();
      yield* play.keydown(Locator.attr("class", "cover-room"), "ArrowRight");
      yield* play.expect(HtmlLocator.role("heading", { level: 2, name: covers[0].title })).toExist();
    }).pipe(Effect.provide(Layer.mergeAll(
      TestHost.layer(),
      htmlHost,
      Router.memory({ routes: ResearchRoutes, url: "/moodboard/" }),
    ))))));
});
