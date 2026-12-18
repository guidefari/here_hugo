import { Effect, Exit, Stream } from "effect";
import { decode, events } from "./protocol.ts";
import { ReplyFailed } from "./reply/events.ts";
import { readReply } from "./reply/read.ts";

export type OpenReply = (signal: AbortSignal) => Promise<Response>;
export type Outcome =
  | { readonly status: "completed"; readonly answer: string }
  | { readonly status: "stopped"; readonly answer: string }
  | {
      readonly status: "failed";
      readonly answer: string;
      readonly message: string;
    };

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
        const messages = Stream.fromReadableStream({
          evaluate: () => source,
          onError: failure,
        }).pipe(
          Stream.mapEffect((message) =>
            Effect.try({ try: () => decode(message), catch: failure }),
          ),
        );
        yield* readReply(messages, (text) => {
          answer += text;
          emit(answer);
        });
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
