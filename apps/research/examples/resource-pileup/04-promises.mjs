import { report, screen, survivors } from "./measure.mjs";

report(
  "promise that never settles, nobody holds it",
  await survivors(100, (index) => {
    const view = screen(index);
    void new Promise(() => {}).then(() => view.rows.length);
    return view;
  }),
  100,
);

let stop;
const shutdown = new Promise((resolve) => {
  stop = resolve;
});
report(
  "Promise.race against one long-lived promise",
  await survivors(100, (index) => {
    const result = screen(index);
    void Promise.race([Promise.resolve(result), shutdown]);
    return result;
  }),
  100,
);
report(
  ".then on one long-lived promise",
  await survivors(100, (index) => {
    const view = screen(index);
    void shutdown.then(() => view.rows.length);
    return view;
  }),
  100,
);
stop();
