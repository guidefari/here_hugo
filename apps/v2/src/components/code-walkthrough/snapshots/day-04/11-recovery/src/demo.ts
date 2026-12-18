import { Effect } from "effect";
import { firstAttempt, secondAttempt } from "./provider.ts";
import { reconnect } from "./reconnect.ts";
import { answer } from "./retry.ts";

const retryDemo = Effect.fnUntraced(function* (log: (line: string) => void) {
  let calls = 0;
  const click = Effect.sleep("2 seconds").pipe(
    Effect.andThen(Effect.sync(() => log("User selects Retry"))),
  );
  const replies = yield* answer(
    () => (++calls === 1 ? firstAttempt : secondAttempt),
    click,
    log,
  );
  for (const reply of replies) {
    log(`Saved reply ${reply.id} (${reply.status}): ${reply.text}`);
  }
});

export function demo(
  mode: "reconnect" | "retry",
  log: (line: string) => void,
  signal: AbortSignal,
) {
  return Effect.runPromise(
    mode === "reconnect" ? reconnect(log) : retryDemo(log),
    { signal },
  );
}
