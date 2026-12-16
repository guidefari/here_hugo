export const playgroundOperations = [
  "workspace",
  "types",
  "run",
  "boot",
  "sync",
  "install",
  "execute",
  "navigate",
  "search",
] as const;
export type PlaygroundOperation = (typeof playgroundOperations)[number];
export const playgroundOutcomes = [
  "success",
  "failed",
  "cancelled",
  "unavailable",
  "invalid",
] as const;
export type PlaygroundOutcome = (typeof playgroundOutcomes)[number];
export const playgroundActions = [
  "search.open",
  "search.result",
  "tab.open",
  "tab.close",
  "folders.expand",
  "folders.collapse",
  "reset",
] as const;
export type PlaygroundAction = (typeof playgroundActions)[number];

interface PlaygroundAttributeInput {
  readonly "playground.operation"?: unknown;
  readonly "playground.outcome"?: unknown;
  readonly "playground.action"?: unknown;
  readonly "playground.search_mode"?: unknown;
  readonly "playground.matches"?: unknown;
  readonly "playground.files"?: unknown;
}

interface PlaygroundAttributes {
  [key: string]: string | number;
}

export function playgroundAttributes(input: PlaygroundAttributeInput): PlaygroundAttributes {
  const result: PlaygroundAttributes = {};
  const operation = input["playground.operation"];
  const outcome = input["playground.outcome"];
  const action = input["playground.action"];
  const mode = input["playground.search_mode"];
  if (playgroundOperations.some((value) => value === operation)) {
    result["playground.operation"] = String(operation);
  }
  if (playgroundOutcomes.some((value) => value === outcome)) {
    result["playground.outcome"] = String(outcome);
  }
  if (playgroundActions.some((value) => value === action)) {
    result["playground.action"] = String(action);
  }
  if (mode === "literal" || mode === "regex") {
    result["playground.search_mode"] = mode;
  }
  for (const key of ["playground.matches", "playground.files"] as const) {
    const value = input[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      result[key] = Math.min(Math.floor(value), 10_000);
    }
  }
  return result;
}
