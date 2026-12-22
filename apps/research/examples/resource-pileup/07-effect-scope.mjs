import { Effect, Fiber } from "effect";
import { print, report, screen, survivors } from "./measure.mjs";

const app = new EventTarget();
let listening = 0;
const countRows = (view) => () => view.rows.length;
const watchResize = (view) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const listener = countRows(view);
      app.addEventListener("resize", listener);
      listening += 1;
      return listener;
    }),
    (listener) =>
      Effect.sync(() => {
        app.removeEventListener("resize", listener);
        listening -= 1;
      }),
  );

report(
  "Effect scope closed by interruption",
  await survivors(100, (index) => {
    const view = screen(index);
    const fiber = Effect.runFork(
      Effect.scoped(watchResize(view).pipe(Effect.andThen(Effect.never))),
    );
    setTimeout(() => Effect.runFork(Fiber.interrupt(fiber)), 1);
    return view;
  }),
  100,
);
print(`  listeners left: ${listening}`);

const forgotten = new EventTarget();
report(
  "interrupted, but the listener was added by hand",
  await survivors(100, (index) => {
    const view = screen(index);
    const fiber = Effect.runFork(
      Effect.sync(() => forgotten.addEventListener("resize", () => view.rows.length)).pipe(
        Effect.andThen(Effect.never),
      ),
    );
    setTimeout(() => Effect.runFork(Fiber.interrupt(fiber)), 1);
    return view;
  }),
  100,
);
forgotten.dispatchEvent(new Event("resize"));
