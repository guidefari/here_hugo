import { expect, it } from "vitest";
import { day01PostFrames } from "./day-01-post";
import { findSnapshot } from "./snapshots/index";

it("links every Day 1 code step to the snapshot that runs its concept", () => {
  expect(day01PostFrames.map((frame) => [frame.title, frame.snapshot])).toEqual([
    ["TypeScript's missing standard library", undefined],
    ["Retrying a GET", undefined],
    ["Define the shared failures", "day-01/03-classify-failures"],
    ["Regular TypeScript fetch", "day-01/01-bare-fetch"],
    ["Check the response", "day-01/02-check-response"],
    ["Handle a failed connection", "day-01/03-classify-failures"],
    ["Wrap the request in a retry loop", "day-01/04-retry-loop"],
    ["Filter retryable failures", "day-01/05-retry-budget"],
    ["Cap the loop at three retries", "day-01/05-retry-budget"],
    ["Space the retries out", "day-01/06-jittered-retry"],
    ["Name the configurable retry options", "day-01/07-with-retry"],
    ["Choose which errors to retry", "day-01/07-with-retry"],
    ["Choose the delay callback", "day-01/07-with-retry"],
    ["Implement the generic retry operation", "day-01/07-with-retry"],
    ["Choose GET and full jitter at the caller", "day-01/07-with-retry"],
    ["Trace the request", "day-01/08-retry-telemetry"],
    ["Record attempts and scheduled retries", "day-01/08-retry-telemetry"],
    ["Now, the Effect way", undefined],
    ["Use fetch inside Effect", "day-01/09-effect-get"],
    ["Name the connection error", "day-01/09-effect-get"],
    ["Check the HTTP response", "day-01/09-effect-get"],
    ["Read the inferred type", "day-01/09-effect-get"],
    ["Start the backoff at 250ms", "day-01/10-effect-retry"],
    ["Randomize each delay", "day-01/10-effect-retry"],
    ["Stop after three retries", "day-01/10-effect-retry"],
    ["Compose them at the call site", "day-01/10-effect-retry"],
    ["Opt into tracing", "day-01/11-effect-retry-telemetry"],
    ["Trace the whole retried operation", "day-01/11-effect-retry-telemetry"],
    ["Observe scheduled retries separately", "day-01/11-effect-retry-telemetry"],
    ["Change one caller, not the request", "day-01/12-single-retry"],
    ["Less project-specific plumbing", undefined],
    ["Someone has to keep that list up to date", undefined],
    ["Discipline doesn't scale", undefined],
  ]);
});

it("links only to snapshots that exist", () => {
  for (const frame of day01PostFrames) {
    if (frame.snapshot !== undefined) {
      expect(findSnapshot(frame.snapshot)).toBeDefined();
    }
  }
});

it("links every Day 1 step that shows code", () => {
  for (const frame of day01PostFrames) {
    expect(frame.snapshot !== undefined).toBe(frame.lines.length > 0);
  }
});
