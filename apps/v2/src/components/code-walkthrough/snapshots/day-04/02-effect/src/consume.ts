import { Effect, Exit, Schema, Stream } from "effect";
import { decode, events } from "./protocol.ts";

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
  const program = Effect.acquireUseRelease(
    Effect.sync(() => new AbortController()),
    (lifetime) =>
      Effect.gen(function* () {
        const response = yield* Effect.tryPromise({
          try: () => open(lifetime.signal),
          catch: failure,
        });
        const source = yield* Effect.try({
          try: () => events(response),
          catch: failure,
        });
        let sawCompletion = false;
        yield* Stream.fromReadableStream({
          evaluate: () => source,
          onError: failure,
        }).pipe(
          Stream.mapEffect((message) =>
            Effect.try({ try: () => decode(message), catch: failure }),
          ),
          Stream.takeUntil((event) => event.type === "completed"),
          Stream.runForEach((event) =>
            Effect.gen(function* () {
              if (event.type === "failed") {
                return yield* new ReplyFailed({ message: event.message });
              }
              if (event.type === "completed") sawCompletion = true;
              else {
                answer += event.text;
                emit(answer);
              }
            }),
          ),
        );
        if (!sawCompletion)
          return yield* new ReplyFailed({
            message: "Unexpected EOF before completed",
          });
      }),
    (lifetime) => Effect.sync(() => lifetime.abort()),
  ).pipe(
    Effect.map((): Outcome => ({ status: "completed", answer })),
    Effect.catch((error) =>
      Effect.succeed<Outcome>({
        status: "failed",
        answer,
        message: error.message,
      }),
    ),
  );
  const exit = await Effect.runPromiseExit(program, { signal });
  if (Exit.isSuccess(exit)) return exit.value;
  if (signal.aborted) return { status: "stopped", answer };
  throw new Error("Unexpected consumer defect", { cause: exit.cause });
}
