import { prepareScenario } from "./scenarios";
import type { PerformanceCapture } from "./capture-schema";

type StageSamples = { first: unknown; last: unknown };

export async function captureBrowserPerformance(options: {
  readonly warmupMs: number;
  readonly durationMs: number;
  readonly scenario: string;
}): Promise<
  Omit<PerformanceCapture, "stage"> & {
    readonly stage: {
      readonly simulationMs: ReadonlyArray<number>;
      readonly renderSubmissionMs: ReadonlyArray<number>;
      readonly first: unknown;
      readonly last: unknown;
    };
  }
> {
  if (
    options.warmupMs < 0 ||
    options.warmupMs > 30_000 ||
    options.durationMs < 1000 ||
    options.durationMs > 60_000 ||
    !Number.isFinite(options.warmupMs) ||
    !Number.isFinite(options.durationMs)
  ) {
    throw new Error("Invalid performance sampling duration");
  }
  await prepareScenario(options.scenario);
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, options.warmupMs);
  });
  if (document.visibilityState !== "visible") {
    throw new Error("Performance captures require a visible foreground tab");
  }

  const page = document;
  page.dispatchEvent(new Event("research:benchmark-reset"));
  const readStudy = () => {
    const controls = page.querySelector(".m54-controls");
    if (controls === null) {
      return null;
    }
    const buttons = [...controls.querySelectorAll("button")];
    const explode = controls.querySelector<HTMLInputElement>("input#m54-explode");
    return {
      variant:
        controls
          .querySelector('[aria-label="Engine size"] [aria-pressed="true"]')
          ?.getAttribute("aria-label") ?? null,
      playing: buttons.some((button) => button.textContent?.trim() === "Pause"),
      speed:
        controls
          .querySelector('[aria-label="Turn the engine"] [aria-pressed="true"]')
          ?.textContent?.trim() ?? null,
      cutaway:
        buttons
          .find((button) => button.textContent?.trim() === "Cutaway")
          ?.getAttribute("aria-pressed") === "true",
      explode: explode?.value ?? null,
    };
  };
  const readCrank = () => {
    return page.querySelector<HTMLInputElement>("input#m54-crank")?.value ?? null;
  };
  const path = location.pathname;
  const studyBefore = readStudy();
  const crankBefore = readCrank();
  const frameIntervalsMs: Array<number> = [];
  const simulationMs: Array<number> = [];
  const renderSubmissionMs: Array<number> = [];
  const stage: StageSamples = { first: null, last: null };
  const supportsLongTasks = PerformanceObserver.supportedEntryTypes.includes("longtask");
  const longTasksMs: Array<number> | null = supportsLongTasks ? [] : null;
  const supportsLongFrames =
    PerformanceObserver.supportedEntryTypes.includes("long-animation-frame");
  const longAnimationFramesMs: Array<number> | null = supportsLongFrames ? [] : null;
  let visibilityChanges = 0;
  let resizeEvents = 0;
  let truncated = false;
  let animationFrame = 0;
  let previousFrame: number | null = null;
  const startedAt = performance.now();
  const onVisibilityChange = () => {
    visibilityChanges += 1;
  };
  const onResize = () => {
    resizeEvents += 1;
  };
  const addLongTasks = (entries: ReadonlyArray<PerformanceEntry>) => {
    if (longTasksMs === null) {
      return;
    }
    for (const entry of entries) {
      if (entry.startTime < startedAt) {
        continue;
      }
      if (longTasksMs.length >= 2000) {
        truncated = true;
        return;
      }
      longTasksMs.push(entry.duration);
    }
  };
  const observer = supportsLongTasks
    ? new PerformanceObserver((list) => addLongTasks(list.getEntries()))
    : null;
  const addLongFrames = (entries: ReadonlyArray<PerformanceEntry>) => {
    if (longAnimationFramesMs === null) {
      return;
    }
    for (const entry of entries) {
      if (entry.startTime < startedAt) {
        continue;
      }
      if (longAnimationFramesMs.length >= 2000) {
        truncated = true;
        return;
      }
      longAnimationFramesMs.push(entry.duration);
    }
  };
  const longFrameObserver = supportsLongFrames
    ? new PerformanceObserver((list) => addLongFrames(list.getEntries()))
    : null;
  const addStageEntries = (entries: ReadonlyArray<PerformanceEntry>) => {
    for (const entry of entries) {
      if (entry.startTime < startedAt) {
        continue;
      }
      if (entry.name === "research:m54:simulation" || entry.name === "research:m54:submit") {
        const target = entry.name === "research:m54:simulation" ? simulationMs : renderSubmissionMs;
        if (target.length >= 20_000) {
          truncated = true;
          continue;
        }
        target.push(Math.round(entry.duration * 1000) / 1000);
      }
      if (entry.name === "research:m54:frame" && "detail" in entry) {
        stage.first ??= entry.detail;
        stage.last = entry.detail;
      }
    }
  };
  const stageObserver = new PerformanceObserver((list) => addStageEntries(list.getEntries()));
  const tick = (now: number) => {
    if (previousFrame !== null) {
      if (frameIntervalsMs.length < 20_000) {
        frameIntervalsMs.push(now - previousFrame);
      } else {
        truncated = true;
      }
    }
    previousFrame = now;
    animationFrame = requestAnimationFrame(tick);
  };
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("resize", onResize);
  try {
    observer?.observe({ type: "longtask" });
    longFrameObserver?.observe({ type: "long-animation-frame" });
    stageObserver.observe({ type: "measure" });
    animationFrame = requestAnimationFrame(tick);
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, options.durationMs);
    });
    addLongTasks(observer?.takeRecords() ?? []);
    addLongFrames(longFrameObserver?.takeRecords() ?? []);
    addStageEntries(stageObserver.takeRecords());
  } finally {
    cancelAnimationFrame(animationFrame);
    observer?.disconnect();
    longFrameObserver?.disconnect();
    stageObserver.disconnect();
    page.dispatchEvent(new Event("research:benchmark-end"));
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("resize", onResize);
  }
  const measuredMs = performance.now() - startedAt;
  const navigation = performance.getEntriesByType("navigation")[0];
  const resourceEntries = performance.getEntriesByType("resource");
  const resources = resourceEntries.flatMap((entry) => {
    if (
      "encodedBodySize" in entry &&
      typeof entry.encodedBodySize === "number" &&
      "transferSize" in entry &&
      typeof entry.transferSize === "number" &&
      "initiatorType" in entry &&
      typeof entry.initiatorType === "string"
    ) {
      return [
        {
          name: entry.name,
          encodedBodySize: entry.encodedBodySize,
          transferSize: entry.transferSize,
          initiatorType: entry.initiatorType,
        },
      ];
    }
    return [];
  });
  return {
    path,
    mode: document.querySelector('script[src*="/@vite/client"]') === null ? "built" : "development",
    environment: {
      userAgent: navigator.userAgent,
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
      devicePixelRatio,
      hardwareConcurrency: navigator.hardwareConcurrency,
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    },
    measuredMs,
    frameIntervalsMs,
    longTasksMs,
    longAnimationFramesMs,
    stage: {
      simulationMs,
      renderSubmissionMs,
      first: stage.first,
      last: stage.last,
    },
    navigation: {
      type:
        navigation && "type" in navigation && typeof navigation.type === "string"
          ? navigation.type
          : null,
      domContentLoadedMs:
        navigation &&
        "domContentLoadedEventEnd" in navigation &&
        typeof navigation.domContentLoadedEventEnd === "number" &&
        navigation.domContentLoadedEventEnd > 0
          ? navigation.domContentLoadedEventEnd
          : null,
      loadMs:
        navigation &&
        "loadEventEnd" in navigation &&
        typeof navigation.loadEventEnd === "number" &&
        navigation.loadEventEnd > 0
          ? navigation.loadEventEnd
          : null,
      firstContentfulPaintMs:
        performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
    },
    resources: {
      count: resourceEntries.length,
      entriesWithBodySizes: resources.filter((entry) => entry.encodedBodySize > 0).length,
      transferBytes: resources.reduce((total, entry) => total + entry.transferSize, 0),
      encodedBodyBytes: resources.reduce((total, entry) => total + entry.encodedBodySize, 0),
      scriptEncodedBodyBytes: resources
        .filter((entry) => entry.initiatorType === "script" || /\.m?js(?:$|\?)/.test(entry.name))
        .reduce((total, entry) => total + entry.encodedBodySize, 0),
      wasmEncodedBodyBytes: resources
        .filter((entry) => /\.wasm(?:$|\?)/.test(entry.name))
        .reduce((total, entry) => total + entry.encodedBodySize, 0),
    },
    studyBefore,
    studyAfter: readStudy(),
    crankBefore,
    crankAfter: readCrank(),
    visibilityChanges,
    resizeEvents,
    visibleAtEnd: document.visibilityState === "visible",
    pathChanged: location.pathname !== path,
    truncated,
  };
}
