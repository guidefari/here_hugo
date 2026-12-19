import { Effect, Exit, Stream } from "effect";
import { failure } from "./protocol.ts";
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
        yield* Stream.runForEach(readReply(response), (text) =>
          Effect.sync(() => {
            answer += text;
            emit(answer);
          }),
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
