import type { WebContainerProcess } from "@webcontainer/api";
import { describe, expect, it } from "vitest";
import { createRuntime } from "./runtime";
import type { RuntimeContainer } from "./runtime";

const tick = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 5);
  });

const ignoreExit = (_code: number) => undefined;

const files = (version: string) => ({
  "package.json": "{}",
  "main.ts": version,
  "other.ts": version,
});

function fakeContainer() {
  const events: Array<string> = [];
  const written = new Map<string, string>();

  function spawnProcess(name: string): WebContainerProcess {
    let finish: (code: number) => void = ignoreExit;
    const exit = new Promise<number>((resolve) => {
      finish = resolve;
    });
    if (name === "install") {
      void tick().then(() => finish(0));
    } else {
      void tick().then(() => {
        events.push(`start ran main.ts=${written.get("main.ts") ?? ""}`);
        finish(0);
      });
    }
    return {
      exit,
      input: new WritableStream<string>(),
      output: new ReadableStream<string>({ start: (controller) => controller.close() }),
      kill: () => {
        events.push(`kill ${name}`);
        finish(1);
      },
      resize: () => undefined,
    };
  }

  const container: RuntimeContainer = {
    async mount(tree) {
      for (const [name, node] of Object.entries(tree)) {
        if ("file" in node && "contents" in node.file && typeof node.file.contents === "string") {
          written.set(name, node.file.contents);
        }
      }
    },
    async spawn(_command, args) {
      const name = args[0] ?? "";
      events.push(`spawn ${name}`);
      return spawnProcess(name);
    },
    fs: {
      async mkdir(path) {
        return path;
      },
      async writeFile(path, contents) {
        events.push(`write ${path}=${contents} begin`);
        await tick();
        written.set(path, contents);
        events.push(`write ${path}=${contents} end`);
      },
    },
  };
  return { container, events };
}

describe("playground runtime", () => {
  it("never interleaves file writes from overlapping runs and only starts the latest", async () => {
    const { container, events } = fakeContainer();
    const statuses: Array<string> = [];
    const runtime = createRuntime(
      { write: () => undefined, size: () => ({ cols: 80, rows: 24 }) },
      (status) => statuses.push(status),
      async () => container,
    );

    await runtime.run(files("first"));
    events.length = 0;

    const a = runtime.run(files("a"));
    await tick();
    const b = runtime.run(files("b"));
    await Promise.all([a, b]);

    const writes = events.filter((event) => event.startsWith("write"));
    const lastA = writes.findLastIndex((event) => event.includes("=a "));
    const firstB = writes.findIndex((event) => event.includes("=b "));
    expect(firstB).toBeGreaterThan(lastA);
    expect(events.filter((event) => event.startsWith("start ran"))).toEqual([
      "start ran main.ts=b",
    ]);
    expect(statuses.at(-1)).toBe("finished");
  });
});
