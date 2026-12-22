# Resource pileup examples

Each file creates 100 "screens", closes them, forces a collection and counts how many are still in memory.

```sh
node apps/research/examples/resource-pileup/run.mjs
CHROME_PATH=/path/to/chrome node apps/research/examples/resource-pileup/browser-detached-dom.mjs
```

The first command runs every numbered example in Node (V8) and Bun (JavaScriptCore). It takes about five seconds.
A few objects can survive in Bun because JavaScriptCore scans the stack conservatively. Read 1 to 3 of 100 as "collected".
