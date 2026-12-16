import { Effect } from "effect";

export const makeStatusRequest = (emit: (line: string) => void) => {
  let request = 0;
  return Effect.gen(function* () {
    yield* Effect.sleep("150 millis");
    const statuses = ["queued", "queued", "running", "running", "complete"];
    const status =
      statuses[Math.min(request++, statuses.length - 1)] ?? "failed";
    emit(`polled ${status}`);
    return status;
  });
};
