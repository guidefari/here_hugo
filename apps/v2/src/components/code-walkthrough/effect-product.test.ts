import { expect, it } from "@effect/vitest";
import { expectTypeOf } from "vitest";
import { Effect } from "effect";
import { makeImportOne, ProductImportError } from "../concurrency-demo/effect-product";
import { importExport } from "./snapshots/day-03/20-stream-rows/src/exports/import-export";
import { ReadExportError } from "./snapshots/day-03/20-stream-rows/src/exports/errors";

it.effect("fetches before saving without widening a product's tagged error", () =>
  Effect.gen(function* () {
    const events: Array<string> = [];
    const error = new ProductImportError({ productId: 5, message: "Supplier unavailable" });
    const importOne = makeImportOne(
      () => Effect.fail(error),
      () =>
        Effect.sync(() => {
          events.push("saved");
        }),
    );
    expectTypeOf(importOne(5)).toEqualTypeOf<Effect.Effect<void, ProductImportError>>();
    const failure = yield* Effect.flip(importOne(5));
    expect(failure).toBe(error);
    expect(failure._tag).toBe("ProductImportError");
    expect(events).toEqual([]);
  }),
);

it.effect("fetches then saves each product in order", () =>
  Effect.gen(function* () {
    const events: Array<string> = [];
    const importOne = makeImportOne(
      (id) =>
        Effect.sync(() => {
          events.push(`fetch:${id}`);
        }),
      (id) =>
        Effect.sync(() => {
          events.push(`save:${id}`);
        }),
    );
    yield* importOne(1);
    expect(events).toEqual(["fetch:1", "save:1"]);
  }),
);

it.effect("keeps the file and original cause when reading an export fails", () =>
  Effect.gen(function* () {
    const failure = yield* Effect.flip(importExport("missing.csv"));
    expect(failure).toBeInstanceOf(ReadExportError);
    expect(failure._tag).toBe("ReadExportError");
    expect(failure.file).toBe("missing.csv");
    expect(failure.cause).toBeInstanceOf(Error);
  }),
);
