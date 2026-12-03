import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { computeHovers, SHARED_SOURCE } from "./hover-types";

const retryableDocumentation =
  "Returns true for NetworkError or HttpError with status 502, 503, or 504.\nReturns false for all other causes.";

it.effect("resolves declared type names in configuration declarations and annotations", () =>
  Effect.gen(function* () {
    const [hovers = []] = yield* computeHovers([
      {
        code: "type RetryOptions = { retries: number }\nconst options: RetryOptions = { retries: 3 }",
        symbols: ["RetryOptions"],
      },
    ]);
    expect(hovers.map((hover) => hover.type)).toEqual([
      "RetryOptions: RetryOptions",
      "RetryOptions: RetryOptions",
    ]);
  }),
);

it.effect(
  "includes compiler documentation on imported retryable references and calls",
  () =>
    Effect.gen(function* () {
      const [hovers = [], libraryHovers = []] = yield* computeHovers([
        {
          code: [
            'import { retryable } from "../shared/errors"',
            "const predicate = retryable",
            "const result = retryable(new Error())",
          ].join("\n"),
          symbols: ["retryable", "predicate", "result"],
        },
        {
          code: [
            'import { Effect } from "effect"',
            "const request = Effect.tryPromise({",
            "  try: () => fetch('/'),",
            "  catch: (cause: unknown) => cause",
            "})",
          ].join("\n"),
          symbols: ["tryPromise"],
        },
      ]);
      const retryableHovers = hovers.filter((hover) => hover.type.startsWith("retryable"));
      expect(retryableHovers.map((hover) => hover.type)).toEqual([
        `retryable: (cause: unknown) => boolean\n\n${retryableDocumentation}`,
        `retryable: (cause: unknown) => boolean\n\n${retryableDocumentation}`,
        `retryable(…): boolean\n\n${retryableDocumentation}`,
      ]);
      expect(
        hovers.filter((hover) => !hover.type.startsWith("retryable")).map((hover) => hover.type),
      ).toEqual(["predicate: (cause: unknown) => boolean", "result: boolean"]);
      expect(libraryHovers.map((hover) => hover.type)).toEqual([
        "tryPromise(…): Effect<Response, unknown, never>",
      ]);
    }),
  60_000,
);

it.effect(
  "follows import aliases to the documented compiler symbol",
  () =>
    Effect.gen(function* () {
      const [hovers = []] = yield* computeHovers([
        {
          code: [
            'import { retryable as shouldRetry } from "../shared/errors"',
            "const result = shouldRetry(null)",
          ].join("\n"),
          symbols: ["shouldRetry"],
        },
      ]);
      expect(hovers.map((hover) => hover.type)).toEqual([
        `shouldRetry: (cause: unknown) => boolean\n\n${retryableDocumentation}`,
        `shouldRetry(…): boolean\n\n${retryableDocumentation}`,
      ]);
    }),
  60_000,
);

it.effect(
  "reads the declaration documentation instead of assigning prose by identifier name",
  () =>
    Effect.gen(function* () {
      const changedSource = SHARED_SOURCE.replace(
        "Returns false for all other causes.",
        "Other failures must not be retried.",
      );
      const [documented = [], unrelated = []] = yield* computeHovers([
        { code: changedSource, symbols: ["retryable"] },
        {
          code: "const retryable = (status: number): string => String(status)\nretryable(503)",
          symbols: ["retryable"],
        },
      ]);
      expect(documented.map((hover) => hover.type)).toEqual([
        "retryable: (cause: unknown) => boolean\n\nReturns true for NetworkError or HttpError with status 502, 503, or 504.\nOther failures must not be retried.",
      ]);
      expect(unrelated.map((hover) => hover.type)).toEqual([
        "retryable: (status: number) => string",
        "retryable(…): string",
      ]);
    }),
  60_000,
);

it.effect(
  "still rejects compiler diagnostics when a documented symbol is requested",
  () =>
    Effect.gen(function* () {
      const failure = yield* computeHovers([
        {
          code: [
            'import { retryable } from "../shared/errors"',
            "const result: string = retryable(null)",
          ].join("\n"),
          symbols: ["retryable"],
        },
      ]).pipe(Effect.flip);
      expect(failure._tag).toBe("CompilerFailure");
      expect(failure.operation).toBe("validate snippets");
      expect(failure.message).toContain("Type 'boolean' is not assignable to type 'string'");
    }),
  60_000,
);
