const operations = [
  "mount",
  "topic",
  "detail",
  "compare",
  "preview",
  "full",
  "video",
  "pan",
  "zoom",
  "move",
  "fit",
  "reset",
  "release",
  "unmount",
] as const;
const outcomes = ["success", "failed", "cancelled"] as const;
export type BoardOperation = (typeof operations)[number];
export type BoardOutcome = (typeof outcomes)[number];

interface BoardAttributeInput {
  readonly "board.operation"?: unknown;
  readonly "board.outcome"?: unknown;
}

interface BoardAttributes {
  [key: string]: string;
}

export function boardAttributes(input: BoardAttributeInput): BoardAttributes {
  const result: BoardAttributes = {};
  const operation = operations.find((value) => value === input["board.operation"]);
  const outcome = outcomes.find((value) => value === input["board.outcome"]);
  if (operation) {
    result["board.operation"] = operation;
  }
  if (outcome) {
    result["board.outcome"] = outcome;
  }
  return result;
}
