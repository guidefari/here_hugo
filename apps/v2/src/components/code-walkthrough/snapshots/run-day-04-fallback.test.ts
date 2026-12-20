import { Effect, Layer, Stream } from "effect";
import { expect, it } from "vitest";
import { reply as plain } from "./day-04/10-fallback/src/typescript";
import { openReply, providersLayer } from "./day-04/10-fallback/src/effect";
import { Providers, reply } from "./day-04/10-fallback/src/reply/fallback";
import {
  ReplyFailed,
  Unavailable as OpeningUnavailable,
} from "./day-04/10-fallback/src/reply/errors";
import { Unavailable } from "./day-04/10-fallback/src/providers";
import type { Provider } from "./day-04/10-fallback/src/providers";
import { snapshotRunner } from "./run-snapshot";

const run = snapshotRunner();

it("preserves the first text and the rest of its batch on every run", async () => {
  const source = Stream.make(
    "",
    "On weekdays,",
    " the café closes",
    " at 6 pm.",
  );
  const response = reply.pipe(
    Stream.provide(
      Layer.succeed(Providers, {
        openReply: (model) =>
          model === "primary"
            ? openReply(source)
            : Effect.die("Unexpected backup"),
      }),
    ),
  );
  for (let index = 0; index < 2; index++) {
    expect(await Effect.runPromise(Stream.runCollect(response))).toEqual([
      "On weekdays,",
      " the café closes",
      " at 6 pm.",
    ]);
  }
});

it("propagates backup failure without trying the backup again", async () => {
  const failure = new OpeningUnavailable({ message: "Backup unavailable" });
  let attempts = 0;
  const layer = Layer.succeed(Providers, {
    openReply: (model) =>
      Effect.suspend(() => {
        if (model === "primary") {
          return Effect.fail(
            new OpeningUnavailable({ message: "Primary unavailable" }),
          );
        }
        attempts++;
        return Effect.fail(failure);
      }),
  });
  const error = await Effect.runPromise(
    Stream.runDrain(reply).pipe(Effect.provide(layer), Effect.flip),
  );
  expect(error).toBe(failure);
  expect(attempts).toBe(1);
});

it("classifies the same provider error differently once text is available", async () => {
  const lost = Stream.fail(new Unavailable("Connection lost"));
  const early = Effect.scoped(Effect.flip(openReply(lost)));
  expect(await Effect.runPromise(early)).toBeInstanceOf(OpeningUnavailable);
  const late = Stream.concat(Stream.make("Partial"), lost);
  const reading = Effect.scoped(
    Effect.gen(function* () {
      const text = yield* openReply(late);
      return yield* Effect.flip(Stream.runDrain(text));
    }),
  );
  expect(await Effect.runPromise(reading)).toBeInstanceOf(ReplyFailed);
});

it("does not open a backup after the provider signal is cancelled", async () => {
  const controller = new AbortController();
  const primary: Provider = async function* () {
    yield "";
    controller.abort();
  };
  let opened = false;
  const backup: Provider = async function* () {
    opened = true;
    yield "Backup";
  };
  const layer = providersLayer({ primary, backup }, controller.signal);
  await expect(
    Effect.runPromise(Stream.runDrain(reply).pipe(Effect.provide(layer))),
  ).rejects.toBeDefined();
  expect(opened).toBe(false);
});

it("runs both implementations before and after the first word", async () => {
  const output = await run("day-04/10-fallback");
  expect(output.filter((line) => line.startsWith("Backup:"))).toHaveLength(2);
  expect(output.filter((line) => line.startsWith("Interrupted."))).toHaveLength(
    2,
  );
}, 15_000);

for (const implementation of ["typescript", "effect"]) {
  it.each(["empty", "both empty", "unavailable", "late", "forbidden", "stop"])(
    `${implementation}: %s only switches on eligible failures before text`,
    async (scenario) => {
      const controller = new AbortController();
      const calls: Array<string> = [];
      const primary: Provider = async function* () {
        try {
          yield "";
          if (scenario === "empty" || scenario === "both empty") {
            return;
          }
          if (scenario === "late") {
            yield "Partial";
          }
          if (scenario === "forbidden") {
            throw new Error("Forbidden");
          }
          if (scenario === "stop") {
            controller.abort();
          }
          throw new Unavailable("Unavailable");
        } finally {
          calls.push("primary closed");
        }
      };
      const backup: Provider = async function* () {
        calls.push("backup opened");
        yield "";
        if (scenario === "both empty") {
          return;
        }
        yield "Backup";
      };
      const text: Array<string> = [];
      const read = async () => {
        if (implementation === "typescript") {
          for await (const part of plain(primary, backup, controller.signal)) {
            text.push(part);
          }
        } else {
          await Effect.runPromise(
            reply.pipe(
              Stream.runForEach((part) => Effect.sync(() => text.push(part))),
              Effect.provide(
                providersLayer({ primary, backup }, controller.signal),
              ),
            ),
            { signal: controller.signal },
          );
        }
      };
      if (scenario === "empty" || scenario === "unavailable") {
        await read();
        expect(calls).toEqual(["primary closed", "backup opened"]);
        expect(text).toEqual(["Backup"]);
      } else if (scenario === "both empty") {
        await expect(read()).rejects.toThrow("Provider returned no text");
        expect(calls).toEqual(["primary closed", "backup opened"]);
        expect(text).toEqual([]);
      } else {
        await expect(read()).rejects.toBeDefined();
        expect(calls).toEqual(["primary closed"]);
        expect(text).toEqual(scenario === "late" ? ["Partial"] : []);
      }
    },
  );
}
