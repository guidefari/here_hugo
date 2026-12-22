import { report, screen, survivors } from "./measure.mjs";

const app = new EventTarget();
report(
  "listener left on a long-lived target",
  await survivors(100, (index) => {
    const view = screen(index);
    app.addEventListener("resize", () => view.rows.length);
    return view;
  }),
  100,
);

const tidy = new EventTarget();
report(
  "listener removed when the screen closes",
  await survivors(100, (index) => {
    const view = screen(index);
    const closed = new AbortController();
    tidy.addEventListener("resize", () => view.rows.length, { signal: closed.signal });
    closed.abort();
    return view;
  }),
  100,
);

app.dispatchEvent(new Event("resize"));
tidy.dispatchEvent(new Event("resize"));
