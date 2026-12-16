import { Effect } from "effect";
import { Session } from "./session.ts";

export const importWithSession = Effect.gen(function* () {
  const session = yield* Session;
  yield* Effect.acquireUseRelease(
    session.openSession,
    session.importProduct,
    session.closeSession,
  );
});
