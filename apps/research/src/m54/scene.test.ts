import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Component } from "effect/ui";
import { Locator } from "effect/ui/testing";
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { Navigate } from "../app";
import { runScene } from "../scene-fixture";
import { chainPath } from "./stage/chain-path";
import { StageReport } from "./stage/settings";
import type { StageSettings } from "./stage/settings";
import { EngineStage } from "./stage/mount";
import { partHref, parts } from "./parts";
import { EngineStudy } from "./study";
import { StudyEvents } from "./study-model";

const resting: StageSettings = {
  part: null,
  variant: "B22",
  crank: 40,
  playing: false,
  rpm: 6,
  explode: 0,
  cutaway: true,
  inspection: "Assembled",
};

const makeStudy = (path: string) => HtmlScene.make(EngineStudy, { path });
type StudyScene = Effect.Success<ReturnType<typeof makeStudy>>;
const runStudy = (path: string, check: (scene: StudyScene) => void) =>
  Effect.runPromise(Effect.scoped(Effect.map(makeStudy(path), check)));

describe("M54 engine study", () => {
  test("opens the tappet-cover gasket inspection and can seat the cover again", () =>
    runStudy("/m54/valve-cover/", (s) => {
      s.expectMount(
        EngineStage({
          ...resting,
          part: "valve-cover",
          cutaway: false,
          inspection: "CoverGasket",
        }),
      );
      s.expect(L.role("button", { name: "Seat tappet cover" })).toExist();
      s.click(L.role("button", { name: "Seat tappet cover" }));
      s.expectMount(
        EngineStage({
          ...resting,
          part: "valve-cover",
          inspection: "Assembled",
        }),
      );
      s.expect(L.role("button", { name: "Show gasket location" })).toExist();
    }));

  test("opens coil access without opening the functional valve cover", () =>
    runStudy("/m54/ignition/", (s) => {
      s.mounted(EngineStage, StageReport.Ready({ reducedMotion: false }));
      s.expectMount(
        EngineStage({
          ...resting,
          part: "ignition",
          cutaway: false,
          inspection: "Coils",
        }),
      );
      s.click(L.role("button", { name: "Seat coil packs" }));
      s.expectMount(
        EngineStage({
          ...resting,
          part: "ignition",
          inspection: "Assembled",
          playing: true,
        }),
      );
    }));

  test("picking a part on the model opens its page", () =>
    runScene("/m54/", (s) => {
      s.childEmit(EngineStudy, "m54-study", StudyEvents.ChosePart({ part: "pistons" }));
      s.resolve(Navigate.make({ href: "/m54/pistons/" }), Component.noop);
    }));

  test("the homepage has an engine room and links to every part", () =>
    runScene("/", (s) => {
      s.expect(L.role("link", { name: "Inside the BMW M54" })).toHaveAttribute("href", "/m54/");
      for (const href of parts.map(({ id }) => partHref(id))) {
        s.expect(Locator.attr("href", href)).toExist();
      }
    }));

  test.each(parts)("deep-links $name with its failures, tools and part numbers", (part) =>
    runStudy(partHref(part.id), (s) => {
      s.mounted(EngineStage, StageReport.Ready({ reducedMotion: true }));
      s.expect(L.role("heading", { level: 1, name: part.name })).toExist();
      for (const { title } of [...part.failures, ...part.refit]) {
        s.expect(Locator.text(title, { exact: true })).toExist();
      }
      for (const { name } of part.tools) {
        s.expect(Locator.text(name, { exact: true })).toExist();
      }
      for (const { number } of part.spares) {
        s.expect(Locator.text(number, { exact: true })).toExist();
      }
    }),
  );

  test("an unknown part offers a way back", () =>
    runStudy("/m54/flux-capacitor/", (s) => {
      s.mounted(EngineStage, StageReport.Ready({ reducedMotion: true }));
      s.expect(L.role("link", { name: "Back to the whole engine" })).toHaveAttribute(
        "href",
        "/m54/",
      );
    }));

  test("starts turning once ready, unless motion is reduced", async () => {
    await runStudy("/m54/", (s) => {
      s.expectMount(EngineStage(resting));
      s.mounted(EngineStage, StageReport.Ready({ reducedMotion: false }));
      s.expect(L.role("button", { name: "Pause" })).toExist();
    });
    await runStudy("/m54/", (s) => {
      s.mounted(EngineStage, StageReport.Ready({ reducedMotion: true }));
      s.expect(L.role("button", { name: "Play" })).toExist();
    });
  });

  test("scrubbing the crank pauses the engine and ignores late reports", () =>
    runStudy("/m54/", (s) => {
      s.mounted(EngineStage, StageReport.Ready({ reducedMotion: false }));
      s.type(L.role("slider", { name: "Crank angle over two turns" }), "360");
      s.mounted(EngineStage, StageReport.Turned({ crank: 52 }));
      s.expectMount(EngineStage({ ...resting, crank: 360 }));
      s.expect(Locator.text("Cylinder 6 is pushing")).toExist();
    }));

  test("selects the part shown by the route and reports parts picked on the model", () =>
    runStudy("/m54/valves/", (s) => {
      s.expectMount(EngineStage({ ...resting, part: "valves" }));
      s.mounted(EngineStage, StageReport.Picked({ part: "pistons" }));
      s.emitted(StudyEvents.ChosePart({ part: "pistons" }));
    }));

  test("keeps the reading available when the model cannot start", () =>
    runStudy("/m54/crankshaft/", (s) => {
      s.mounted(EngineStage, StageReport.Unavailable());
      s.expect(Locator.text("needs WebGL")).toExist();
      s.expect(L.role("heading", { level: 1, name: "Crankshaft" })).toExist();
    }));
});

describe("chain path", () => {
  test("is a closed loop without jumps", () => {
    const path = chainPath({ centre: [0, 0], radius: 27 }, { centre: [330, -59], radius: 55 });
    const steps = 400;
    for (let index = 0; index < steps; index += 1) {
      const from = path.at((index / steps) * path.length);
      const to = path.at(((index + 1) / steps) * path.length);
      expect(Math.hypot(to.y - from.y, to.z - from.z)).toBeLessThanOrEqual(
        path.length / steps + 0.001,
      );
    }
  });
});
