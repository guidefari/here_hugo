import { Context, Effect, Exit } from "effect";

export const alice = [1, 2, 3];
export const bob = [4, 5, 6];
export const requestMs = 3000;

export const RequestProgress = Context.Reference<
  (id: number, status: "queued" | "fetching" | "cancelled" | "done") => void
>("ProductRequestProgress", {
  defaultValue: () => {
    const start = performance.now();
    return (id, status) => {
      const seconds = ((performance.now() - start) / 1000).toFixed(2);
      const user = alice.includes(id) ? "Alice" : "Bob";
      console.log(`[${seconds}s] ${user}: product ${id} ${status}`);
    };
  },
});

export const fetchProduct = (id: number) =>
  Effect.gen(function* () {
    const report = yield* RequestProgress;
    report(id, "fetching");
    yield* Effect.sleep(requestMs).pipe(
      Effect.onExit((exit) =>
        Effect.sync(() =>
          report(id, Exit.isSuccess(exit) ? "done" : "cancelled"),
        ),
      ),
    );
  });
