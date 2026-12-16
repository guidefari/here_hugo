import { WebContainer } from "@webcontainer/api";
import type { FileSystemTree, WebContainerProcess } from "@webcontainer/api";
import type { Files } from "./edits";
import { parentDirectories, toFileSystemTree } from "./file-tree";
import { RunStatus } from "./status";
import type { RunStatusValue } from "./status";
import { reportCrash } from "@here/telemetry";
import { startPlaygroundOperation } from "./telemetry";
import type { PlaygroundObservation, PlaygroundOperation } from "./telemetry";

export interface RuntimeOutput {
  write(chunk: string): void;
  size(): { readonly cols: number; readonly rows: number };
}

export interface Runtime {
  run(files: Files): Promise<void>;
  stop(): void;
}

export interface RuntimeContainer {
  mount(tree: FileSystemTree): Promise<void>;
  spawn(
    command: string,
    args: Array<string>,
    options: { readonly terminal: { readonly cols: number; readonly rows: number } },
  ): Promise<WebContainerProcess>;
  readonly fs: {
    mkdir(path: string, options: { recursive: true }): Promise<string>;
    writeFile(path: string, contents: string): Promise<void>;
  };
}

let bootPromise: Promise<WebContainer> | undefined;

function bootOnce(): Promise<RuntimeContainer> {
  bootPromise ??= WebContainer.boot({ workdirName: "playground" });
  return bootPromise;
}

async function spawnStreaming(
  container: RuntimeContainer,
  command: string,
  args: Array<string>,
  output: RuntimeOutput,
): Promise<WebContainerProcess> {
  const child = await container.spawn(command, args, { terminal: output.size() });
  void child.output.pipeTo(new WritableStream({ write: (chunk) => output.write(chunk) }));
  return child;
}

export function createRuntime(
  output: RuntimeOutput,
  onStatus: (status: RunStatusValue) => void,
  boot: () => Promise<RuntimeContainer> = bootOnce,
): Runtime {
  let current: WebContainerProcess | undefined;
  let queue: Promise<void> = Promise.resolve();
  let installedPackageJson: string | undefined;
  let mounted = false;
  let generation = 0;
  let activeRun: PlaygroundObservation | undefined;

  function exclusive(task: () => Promise<void>): Promise<void> {
    const next = queue.then(task, task);
    queue = next.catch(() => undefined);
    return next;
  }

  async function sync(container: RuntimeContainer, files: Files): Promise<void> {
    if (!mounted) {
      await container.mount(toFileSystemTree(files));
      mounted = true;
      return;
    }
    for (const [path, contents] of Object.entries(files)) {
      for (const directory of parentDirectories(path)) {
        await container.fs.mkdir(directory, { recursive: true });
      }
      await container.fs.writeFile(path, contents);
    }
  }

  async function run(files: Files): Promise<void> {
    stop();
    const runId = ++generation;
    const isCurrent = () => runId === generation;
    const observation = startPlaygroundOperation("run");
    activeRun = observation;

    async function observe<A>(
      operation: PlaygroundOperation,
      task: () => Promise<A>,
      successful: (value: A) => boolean = () => true,
    ): Promise<A> {
      const phase = startPlaygroundOperation(operation, observation);
      try {
        const value = await task();
        let outcome: "success" | "failed" | "cancelled" = successful(value) ? "success" : "failed";
        if (!isCurrent()) {
          outcome = "cancelled";
        }
        phase.finish(outcome);
        return value;
      } catch (error) {
        phase.finish(isCurrent() ? "failed" : "cancelled");
        throw error;
      }
    }

    async function start(container: RuntimeContainer, args: Array<string>) {
      const child = await spawnStreaming(container, "npm", args, output);
      if (!isCurrent()) {
        child.kill();
        return undefined;
      }
      current = child;
      return child;
    }

    onStatus(RunStatus.booting);
    if (!mounted) {
      output.write("Starting Node in this browser…\r\n");
    }
    try {
      await exclusive(() => execute(files, isCurrent, start, observe, observation));
    } catch (error) {
      observation.finish(isCurrent() ? "failed" : "cancelled");
      if (isCurrent() && error instanceof Error) {
        reportCrash(error);
      }
      throw error;
    } finally {
      if (isCurrent()) {
        activeRun = undefined;
      }
    }
  }

  async function execute(
    files: Files,
    isCurrent: () => boolean,
    start: (
      container: RuntimeContainer,
      args: Array<string>,
    ) => Promise<WebContainerProcess | undefined>,
    observe: <A>(
      operation: PlaygroundOperation,
      task: () => Promise<A>,
      successful?: (value: A) => boolean,
    ) => Promise<A>,
    observation: PlaygroundObservation,
  ): Promise<void> {
    if (!isCurrent()) {
      return;
    }
    const container = await observe("boot", boot);
    if (!isCurrent()) {
      return;
    }
    try {
      await observe("sync", () => sync(container, files));
      if (!isCurrent()) {
        return;
      }

      const packageJson = files["package.json"] ?? "";
      if (installedPackageJson !== packageJson) {
        onStatus(RunStatus.installing);
        output.write("Installing packages. Your code will run automatically.\r\n");
        output.write("\u001b[2m$ npm install\u001b[0m\r\n");
        const installCode = await observe(
          "install",
          async () => {
            const install = await start(container, ["install"]);
            return install?.exit;
          },
          (code) => code === 0,
        );
        if (!isCurrent()) {
          return;
        }
        if (installCode !== 0) {
          observation.finish("failed");
          onStatus(RunStatus.failed);
          output.write(`\r\n\u001b[31mnpm install exited with code ${installCode}\u001b[0m\r\n`);
          return;
        }
        installedPackageJson = packageJson;
      }

      onStatus(RunStatus.running);
      output.write("\u001b[2m$ npm start\u001b[0m\r\n");
      const code = await observe(
        "execute",
        async () => {
          const program = await start(container, ["start"]);
          return program?.exit;
        },
        (code) => code === 0,
      );
      if (!isCurrent()) {
        return;
      }
      current = undefined;
      observation.finish(code === 0 ? "success" : "failed");
      onStatus(code === 0 ? RunStatus.finished : RunStatus.failed);
      output.write(`\r\n\u001b[2mProcess exited with code ${code}\u001b[0m\r\n`);
    } catch (error) {
      if (!isCurrent()) {
        return;
      }
      onStatus(RunStatus.failed);
      observation.finish("failed");
      if (error instanceof Error) {
        reportCrash(error);
      }
      output.write(
        `\r\n\u001b[31m${error instanceof Error ? error.message : String(error)}\u001b[0m\r\n`,
      );
    }
  }

  function stop(): void {
    activeRun?.finish("cancelled");
    activeRun = undefined;
    generation += 1;
    current?.kill();
    current = undefined;
  }

  return { run, stop };
}
