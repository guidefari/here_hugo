import { Effect, Stream } from "effect";
import { expect, it } from "vitest";
import { reply as plain } from "./day-04/10-fallback/src/typescript";
import { reply as effect } from "./day-04/10-fallback/src/effect";
import { Unavailable } from "./day-04/10-fallback/src/providers";
import type { Provider } from "./day-04/10-fallback/src/providers";
import { snapshotRunner } from "./run-snapshot";

const run = snapshotRunner();

it("runs both implementations before and after the first word", async () => {
  const output = await run("day-04/10-fallback");
  expect(output.filter((line) => line.startsWith("Backup:"))).toHaveLength(2);
  expect(output.filter((line) => line.startsWith("Interrupted."))).toHaveLength(
    2,
  );
}, 15_000);

for (const implementation of ["typescript", "effect"]) {
  it.each(["empty", "unavailable", "late", "forbidden", "stop"])(
    `${implementation}: %s only switches on eligible failures before text`,
    async (scenario) => {
      const controller = new AbortController();
      const calls: Array<string> = [];
      const primary: Provider = async function* () {
        try {
          yield "";
          if (scenario === "empty") {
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
            effect(primary, backup, controller.signal).pipe(
              Stream.runForEach((part) => Effect.sync(() => text.push(part))),
            ),
            { signal: controller.signal },
          );
        }
      };
      if (scenario === "empty" || scenario === "unavailable") {
        await read();
        expect(calls).toEqual(["primary closed", "backup opened"]);
        expect(text).toEqual(["Backup"]);
      } else {
        await expect(read()).rejects.toBeDefined();
        expect(calls).toEqual(["primary closed"]);
        expect(text).toEqual(scenario === "late" ? ["Partial"] : []);
      }
    },
  );
}
