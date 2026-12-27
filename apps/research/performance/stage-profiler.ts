import type { StageSnapshot } from "./capture-schema";

export function createM54Profiler(options: {
  readonly enabled: boolean;
  readonly host: HTMLElement;
  readonly reset: () => void;
  readonly stop: () => void;
}) {
  if (!options.enabled) {
    return null;
  }
  options.host.dataset.performanceProfile = "m54";
  document.addEventListener("research:benchmark-reset", options.reset);
  document.addEventListener("research:benchmark-end", options.stop);
  return {
    record: (
      timing: {
        readonly start: number;
        readonly updated: number;
        readonly submitted: number;
      },
      snapshot: StageSnapshot,
    ) => {
      performance.measure("research:m54:simulation", {
        start: timing.start,
        end: timing.updated,
      });
      performance.measure("research:m54:submit", {
        start: timing.updated,
        end: timing.submitted,
      });
      performance.measure("research:m54:frame", {
        start: timing.submitted,
        duration: 0,
        detail: snapshot,
      });
      performance.clearMeasures("research:m54:simulation");
      performance.clearMeasures("research:m54:submit");
      performance.clearMeasures("research:m54:frame");
    },
    dispose: () => {
      document.removeEventListener("research:benchmark-reset", options.reset);
      document.removeEventListener("research:benchmark-end", options.stop);
      delete options.host.dataset.performanceProfile;
    },
  };
}
