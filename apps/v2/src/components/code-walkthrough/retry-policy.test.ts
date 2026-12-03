import { expect, it } from "@effect/vitest";
import { Duration, Effect, Exit, Random, Schedule } from "effect";

it.effect("keeps full jitter below each backoff and stops after three retries", () =>
  Effect.gen(function* () {
    const policy = Schedule.exponential("250 millis").pipe(
      Schedule.modifyDelay(({ duration }) => Random.nextBetween(0, Duration.toMillis(duration))),
      Schedule.upTo({ times: 3 }),
    );
    const step = yield* Schedule.toStep(policy);
    for (const upper of [250, 500, 1000]) {
      const [, duration] = yield* step(0, undefined);
      expect(Duration.toMillis(duration)).toBeGreaterThanOrEqual(0);
      expect(Duration.toMillis(duration)).toBeLessThan(upper);
    }
    expect(Exit.isFailure(yield* Effect.exit(step(0, undefined)))).toBe(true);
  }).pipe(Random.withSeed("full-jitter")),
);
