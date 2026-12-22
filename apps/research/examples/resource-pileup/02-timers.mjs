import { report, screen, survivors } from "./measure.mjs";

const running = [];
report(
  "setInterval never cleared",
  await survivors(100, (index) => {
    const view = screen(index);
    running.push(setInterval(() => view.rows.length, 60_000));
    return view;
  }),
  100,
);
running.forEach(clearInterval);

report(
  "setInterval cleared when the screen closes",
  await survivors(100, (index) => {
    const view = screen(index);
    clearInterval(setInterval(() => view.rows.length, 60_000));
    return view;
  }),
  100,
);
