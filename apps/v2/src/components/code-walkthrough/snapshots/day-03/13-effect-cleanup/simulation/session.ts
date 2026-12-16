import { Effect, Exit } from "effect";

export interface ImportSession {
  state: "open" | "closed";
  closeCount: number;
}

export type SessionEvent =
  | { readonly type: "opened" }
  | { readonly type: "begin"; readonly lane: "importing" | "close session" }
  | {
      readonly type: "end";
      readonly lane: "importing" | "close session";
      readonly interrupted: boolean;
    }
  | { readonly type: "closed" };

export function createImportSimulation(
  emit: (event: SessionEvent) => void = () => {},
) {
  const session: ImportSession = { state: "closed", closeCount: 0 };
  return {
    session,
    openSession: Effect.sync(() => {
      session.state = "open";
      emit({ type: "opened" });
      return session;
    }),
    importProduct: (current: ImportSession) =>
      Effect.suspend(() => {
        if (current.state !== "open") return Effect.die("Session is not open");
        emit({ type: "begin", lane: "importing" });
        return Effect.sleep(4000);
      }).pipe(
        Effect.onExit((exit) =>
          Effect.sync(() =>
            emit({
              type: "end",
              lane: "importing",
              interrupted: Exit.hasInterrupts(exit),
            }),
          ),
        ),
      ),
    closeSession: (current: ImportSession) =>
      Effect.gen(function* () {
        yield* Effect.sync(() => {
          current.closeCount += 1;
          emit({ type: "begin", lane: "close session" });
        });
        yield* Effect.sleep(1000);
        yield* Effect.sync(() => {
          current.state = "closed";
          emit({ type: "end", lane: "close session", interrupted: false });
          emit({ type: "closed" });
        });
      }),
  };
}
