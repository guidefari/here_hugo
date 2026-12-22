import { print, report, screen, survivors } from "./measure.mjs";

const handlers = [];
report(
  "small callback, large value captured by a sibling",
  await survivors(100, (index) => {
    const view = screen(index);
    const label = `screen ${index}`;
    const unused = () => view.rows.length;
    handlers.push(() => label);
    void unused;
    return view;
  }),
  100,
);

const separate = [];
const labelOnly = (label) => () => label;
report(
  "small callback made in its own function",
  await survivors(100, (index) => {
    const view = screen(index);
    separate.push(labelOnly(`screen ${index}`));
    return view;
  }),
  100,
);
print(`  callbacks kept on purpose: ${handlers.length + separate.length}`);
