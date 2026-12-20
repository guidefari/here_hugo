import { Context, Data, Effect, Stream } from "effect";

export class SaveFailed extends Data.TaggedError("SaveFailed")<{
  readonly cause: unknown;
}> {}

export const ReplyStore = Context.Service<{
  readonly savePartial: (answer: string) => Effect.Effect<void, SaveFailed>;
  readonly latest: Effect.Effect<string>;
}>("chat/ReplyStore");

export const saveReply = <E>(deltas: Stream.Stream<string, E>) =>
  ReplyStore.use(({ savePartial }) =>
    deltas.pipe(
      Stream.groupedWithin(3, "1 second"),
      Stream.scan(
        () => "",
        (answer, batch) => answer + batch.join(""),
      ),
      Stream.drop(1),
      Stream.runForEach(savePartial),
    ),
  );
