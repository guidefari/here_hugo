import { Array, Effect, Exit, Match, Stream } from "effect";
import { replyEvents } from "../protocol.ts";
import { ReplyFailed, type ReplyEvent } from "./events.ts";

const incomplete = Stream.fail(
  new ReplyFailed({ message: "Unexpected EOF before completed" }),
);

export const readReply = (
  response: Response,
): Stream.Stream<string, ReplyFailed> =>
  Stream.concat(replyEvents(response), incomplete).pipe(
    Stream.mapEffect(
      Match.type<ReplyEvent>().pipe(
        Match.discriminatorsExhaustive("type")({
          delta: ({ text }) => Effect.succeed(Array.make(text)),
          completed: () => Effect.succeed(Exit.void),
          failed: ({ message }) => Effect.fail(new ReplyFailed({ message })),
        }),
      ),
    ),
    Stream.flattenTake,
  );
