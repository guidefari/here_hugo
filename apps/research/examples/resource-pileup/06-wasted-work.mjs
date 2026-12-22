import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as pause } from "node:timers/promises";
import { print } from "./measure.mjs";

let finished = 0;
let dropped = 0;
const server = createServer((request, response) => {
  const work = setTimeout(() => {
    finished += 1;
    response.end("results");
  }, 150);
  response.on("close", () => {
    if (!response.writableEnded) {
      dropped += 1;
      clearTimeout(work);
    }
  });
}).listen(0);
await once(server, "listening");
const url = `http://127.0.0.1:${server.address().port}`;
const search = async (signal) => {
  try {
    const response = await fetch(url, { signal });
    await response.text();
  } catch (error) {
    if (error.name !== "AbortError") {
      throw error;
    }
  }
};

for (let index = 0; index < 5; index++) {
  void search();
}
await pause(400);
print(`  leave without aborting: ${finished} finished, ${dropped} stopped early`);

finished = 0;
dropped = 0;
for (let index = 0; index < 5; index++) {
  const left = new AbortController();
  void search(left.signal);
  setTimeout(() => left.abort(), 40);
}
await pause(400);
print(`  abort on leaving:       ${finished} finished, ${dropped} stopped early`);
server.close();
server.closeAllConnections();
