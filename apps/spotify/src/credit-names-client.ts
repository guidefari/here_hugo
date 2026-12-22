import { Effect, Schema } from "effect";
import { CreditNames } from "../shared/credit-split";

let known: ReadonlyArray<string> = [];
let request: Promise<ReadonlyArray<string>> | undefined;

export class CreditNamesUnavailable extends Schema.TaggedError<CreditNamesUnavailable>()(
  "CreditNamesUnavailable",
  {},
) {}

export const readCreditNames = Effect.fn("Library.readCreditNames")(function* (
  send: typeof window.fetch,
) {
  const signal = yield* Effect.abortSignal;
  const response = yield* Effect.tryPromise({
    try: () =>
      send("/api/listening/credit-names", {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      }),
    catch: () => new CreditNamesUnavailable(),
  });
  if (response.status !== 200) {
    return yield* new CreditNamesUnavailable();
  }
  const body = yield* Effect.tryPromise({
    try: () => response.text(),
    catch: () => new CreditNamesUnavailable(),
  });
  const { names } = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(CreditNames))(body);
  return names;
}, Effect.scoped);

export const knownCreditNames = () => known;

export function loadCreditNames() {
  request ??= Effect.runPromise(readCreditNames(fetch)).then(
    (names) => {
      known = names;
      return names;
    },
    () => {
      request = undefined;
      return known;
    },
  );
  return request;
}
