import { Effect, Exit, Match, Schema, Stream } from "effect";
import { decode, events, type ReplyEvent } from "./protocol.ts";

export type OpenReply = (signal: AbortSignal) => Promise<Response>;
export type Outcome =
  | { readonly status: "completed"; readonly answer: string }
  | { readonly status: "stopped"; readonly answer: string }
  | {
      readonly status: "failed";
      readonly answer: string;
      readonly message: string;
    };

class ReplyFailed extends Schema.TaggedError<
  ReplyFailed,
  { readonly brand: unique symbol }
>()("ReplyFailed", {
  message: Schema.String,
}) {}

const failure = (cause: unknown) =>
  new ReplyFailed({
    message: cause instanceof Error ? cause.message : "Reply failed",
  });

export async function consume(
  open: OpenReply,
  emit: (answer: string) => void,
  signal: AbortSignal,
): Promise<Outcome> {
  let answer = "";
  if (signal.aborted) return { status: "stopped", answer };
  const handleEvent = Match.type<ReplyEvent>().pipe(
    Match.discriminatorsExhaustive("type")({
      delta: ({ text }) =>
        Effect.sync(() => {
          answer += text;
          emit(answer);
        }),
      completed: () => Effect.void,
      failed: ({ message }) => Effect.fail(new ReplyFailed({ message })),
    }),
  );
  const incomplete = Stream.fail(
    new ReplyFailed({ message: "Unexpected EOF before completed" }),
  );
  const program = Effect.acquireUseRelease(
    Effect.sync(() => new AbortController()),
    (request) =>
      Effect.gen(function* () {
        const response = yield* Effect.tryPromise({
          try: () => open(request.signal),
          catch: failure,
        });
        const source = yield* Effect.try({
          try: () => events(response),
          catch: failure,
        });
        yield* Stream.fromReadableStream({
          evaluate: () => source,
          onError: failure,
        }).pipe(
          Stream.mapEffect((message) =>
            Effect.try({ try: () => decode(message), catch: failure }),
          ),
          Stream.concat(incomplete),
          Stream.takeUntil((event) => event.type === "completed"),
          Stream.runForEach(handleEvent),
        );
      }),
    (request) => Effect.sync(() => request.abort()),
  ).pipe(
    Effect.match({
      onSuccess: (): Outcome => ({ status: "completed", answer }),
      onFailure: (error): Outcome => ({
        status: "failed",
        answer,
        message: error.message,
      }),
    }),
  );
  const exit = await Effect.runPromiseExit(program, { signal });
  return Exit.match(exit, {
    onSuccess: (outcome) => outcome,
    onFailure: (cause): Outcome => {
      if (signal.aborted) return { status: "stopped", answer };
      throw new Error("Unexpected consumer defect", { cause });
    },
  });
}
