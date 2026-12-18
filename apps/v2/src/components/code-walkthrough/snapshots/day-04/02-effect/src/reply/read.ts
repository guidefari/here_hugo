import { Effect, Match, Stream } from "effect";
import { ReplyFailed, type ReplyEvent } from "./events.ts";

const incomplete = Stream.fail(
  new ReplyFailed({ message: "Unexpected EOF before completed" }),
);

export const readReply = (
  events: Stream.Stream<ReplyEvent, ReplyFailed>,
  append: (text: string) => void,
) =>
  Stream.concat(events, incomplete).pipe(
    Stream.takeUntil((event) => event.type === "completed"),
    Stream.runForEach(
      Match.type<ReplyEvent>().pipe(
        Match.discriminatorsExhaustive("type")({
          delta: ({ text }) => Effect.sync(() => append(text)),
          completed: () => Effect.void,
          failed: ({ message }) => Effect.fail(new ReplyFailed({ message })),
        }),
      ),
    ),
  );
