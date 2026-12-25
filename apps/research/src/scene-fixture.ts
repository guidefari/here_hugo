import { Component } from "effect/ui";
import { HtmlScene } from "effect/ui/html/testing";
import { HtmlCommand } from "effect/ui/html";
import { Effect, Schema } from "effect";
import generated from "../.generated/reports.json";
import { ChangedLocation, ResearchAppNoDeps, ResearchAppProps, ScrollToAnchor } from "./app";
import { readingPosition } from "./reader";
import { splitInteractiveMarkup } from "./reader-view";
import { RenderReportMarkup } from "./report-markup";
import { SyncPileupTooltip } from "./pileup/view";

const propsAt = (path: string) =>
  Schema.decodeUnknownSync(ResearchAppProps)({
    reports: generated,
    initialUrl: `https://research.test${path}`,
  });
const makeScene = (path: string) => HtmlScene.make(ResearchAppNoDeps, propsAt(path));
export type ResearchScene = Effect.Success<ReturnType<typeof makeScene>>;
const scenePaths = new WeakMap<ResearchScene, string>();

export function settleFocus(scene: ResearchScene) {
  scene.resolve(HtmlCommand.Focus, { found: true });
}

function acknowledgeMarkup(scene: ResearchScene, path: string) {
  const pathname = new URL(path, "https://research.test").pathname;
  if (scenePaths.get(scene) === pathname) return;
  scenePaths.set(scene, pathname);
  const report = generated.find(
    (entry) => `/reports/${entry.id}/` === `${pathname.replace(/\/$/, "")}/`,
  );
  if (!report) {
    return;
  }
  if (report.chapters.length === 0) {
    scene.mounted(RenderReportMarkup({ html: report.html }));
    return;
  }
  for (const chapter of report.chapters) {
    const slice = report.html.slice(chapter.start, chapter.end);
    const segments = splitInteractiveMarkup(slice);
    if (segments === null) {
      scene.mounted(RenderReportMarkup({ html: slice }));
      continue;
    }
    for (const segment of segments) {
      if (segment.kind === "html") {
        scene.mounted(RenderReportMarkup({ html: segment.html }));
      } else if (segment.widget === "pileup-lab") {
        scene.mounted(SyncPileupTooltip({ active: null, pinned: false, ready: false }));
      } else if (segment.widget !== "yield-trace") {
        scene.mounted(RenderReportMarkup({ html: segment.raw }));
      }
    }
  }
}

function settleReportScroll(scene: ResearchScene, path: string) {
  const url = new URL(path, "https://research.test");
  const report = generated.find(
    (entry) => `/reports/${entry.id}/` === `${url.pathname.replace(/\/$/, "")}/`,
  );
  if (!report) {
    return;
  }
  const anchor = decodeURIComponent(url.hash.slice(1));
  const { chapter } = readingPosition(report, anchor);
  if (chapter && anchor !== "" && anchor !== chapter.slug) {
    scene.resolve(ScrollToAnchor, Component.noop);
    return;
  }
  scene.resolve(HtmlCommand.ScrollIntoView, { found: true });
}

export function arrive(scene: ResearchScene, path: string) {
  scene.subscription("location", ChangedLocation({ href: `https://research.test${path}` }));
  settleFocus(scene);
  settleReportScroll(scene, path);
  acknowledgeMarkup(scene, path);
}

export function runScene(path: string, check: (scene: ResearchScene) => void) {
  return Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const scene = yield* makeScene(path);
        settleFocus(scene);
        acknowledgeMarkup(scene, path);
        check(scene);
      }),
    ),
  );
}
