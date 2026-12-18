import { Effect, Match, Stream } from "effect";

export const attempt = Effect.fnUntraced(function* (
  id: number,
  deltas: Stream.Stream<string, string>,
  log: (line: string) => void,
) {
  let text = "";
  return yield* deltas.pipe(
    Stream.runForEach((delta) =>
      Effect.sync(() => {
        text += delta;
        log(`Reply ${id}: ${text}`);
      }),
    ),
    Effect.match({
      onFailure: (error) => ({ id, text, status: "failed" as const, error }),
      onSuccess: () => ({ id, text, status: "complete" as const }),
    }),
  );
});

export const answer = Effect.fnUntraced(function* (
  generate: () => Stream.Stream<string, string>,
  waitForRetry: Effect.Effect<void>,
  log: (line: string) => void,
) {
  const first = yield* attempt(1, generate(), log);
  return yield* Match.value(first).pipe(
    Match.discriminatorsExhaustive("status")({
      complete: (reply) => Effect.succeed([reply]),
      failed: (reply) =>
        Effect.gen(function* () {
          log(`${reply.error}. Reply 1 is incomplete.`);
          yield* waitForRetry;
          const second = yield* attempt(2, generate(), log);
          return [reply, second];
        }),
    }),
  );
});
