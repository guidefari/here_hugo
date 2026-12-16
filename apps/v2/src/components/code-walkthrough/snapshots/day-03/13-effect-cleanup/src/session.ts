import { Context } from "effect";
import type { Effect } from "effect";
import type { ImportSession } from "../simulation/session.ts";

export class Session extends Context.Service<
  Session,
  {
    readonly openSession: Effect.Effect<ImportSession>;
    readonly importProduct: (
      session: ImportSession,
    ) => Effect.Effect<void, Error>;
    readonly closeSession: (session: ImportSession) => Effect.Effect<void>;
  }
>()("Session") {}
