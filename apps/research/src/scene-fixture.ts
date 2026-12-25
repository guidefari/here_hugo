import { Component } from "effect/ui";
import { HtmlScene } from "effect/ui/html/testing";
import { HtmlCommand } from "effect/ui/html";
import { Effect, Schema } from "effect";
import generated from "../.generated/reports.json";
import { ChangedLocation, ResearchAppNoDeps, ResearchAppProps, ScrollToAnchor } from "./app";
import { readingPosition } from "./reader";
import { PILEUP_LAB_MARKER } from "./reader-view";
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
    const splitAt = slice.indexOf(PILEUP_LAB_MARKER);
    if (splitAt === -1) {
      scene.mounted(RenderReportMarkup({ html: slice }));
    } else {
      scene.mounted(RenderReportMarkup({ html: slice.slice(0, splitAt) }));
      scene.mounted(SyncPileupTooltip({ active: null, pinned: false, ready: false }));
      scene.mounted(RenderReportMarkup({ html: slice.slice(splitAt + PILEUP_LAB_MARKER.length) }));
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
