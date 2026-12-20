import { Context, Effect, type Scope, Stream } from "effect";
import type { ReplyFailed, Unavailable } from "./errors.ts";

export interface ProviderService {
  readonly openReply: (
    model: "primary" | "backup",
  ) => Effect.Effect<
    Stream.Stream<string, ReplyFailed>,
    Unavailable | ReplyFailed,
    Scope.Scope
  >;
}

export class Providers extends Context.Service<Providers, ProviderService>()(
  "chat/Providers",
) {}

export const reply = Providers.use(({ openReply }) =>
  openReply("primary").pipe(
    Effect.catchTag("Unavailable", () => openReply("backup")),
  ),
).pipe(Stream.unwrap);
