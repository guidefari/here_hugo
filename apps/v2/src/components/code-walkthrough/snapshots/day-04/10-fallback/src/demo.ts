import { Effect, Stream } from "effect";
import { providers, Unavailable } from "./providers.ts";
import { reply as plain } from "./typescript.ts";
import { providersLayer } from "./effect.ts";
import { reply } from "./reply/fallback.ts";

export async function demo(
  implementation: "typescript" | "effect",
  emit: (line: string) => void,
  signal: AbortSignal,
) {
  for (const late of [false, true]) {
    signal.throwIfAborted();
    emit(late ? "Failure after the first words" : "Failure before any text");
    try {
      await attempt(implementation, emit, signal, late);
    } catch (error) {
      if (!(error instanceof Unavailable) || signal.aborted) throw error;
      emit("Interrupted. Keep the partial answer.");
    }
  }
}

async function attempt(
  implementation: "typescript" | "effect",
  emit: (line: string) => void,
  signal: AbortSignal,
  late: boolean,
) {
  const { primary, backup } = providers(emit, late);
  let answer = "";
  const append = (text: string) => {
    answer += text;
    emit(answer);
  };
  if (implementation === "typescript") {
    for await (const text of plain(primary, backup, signal)) append(text);
  } else {
    await Effect.runPromise(
      reply.pipe(
        Stream.runForEach((text) => Effect.sync(() => append(text))),
        Effect.catchTag("ReplyFailed", (error) =>
          answer
            ? Effect.sync(() => emit("Interrupted. Keep the partial answer."))
            : Effect.fail(error),
        ),
        Effect.provide(providersLayer({ primary, backup }, signal)),
      ),
      { signal },
    );
  }
}
