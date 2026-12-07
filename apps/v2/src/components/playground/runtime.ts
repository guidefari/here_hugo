import { WebContainer } from "@webcontainer/api";
import type { FileSystemTree, WebContainerProcess } from "@webcontainer/api";
import type { Files } from "./edits";
import { parentDirectories, toFileSystemTree } from "./file-tree";
import { RunStatus } from "./status";
import type { RunStatusValue } from "./status";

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
    await exclusive(() => execute(files, isCurrent, start));
  }

  async function execute(
    files: Files,
    isCurrent: () => boolean,
    start: (
      container: RuntimeContainer,
      args: Array<string>,
    ) => Promise<WebContainerProcess | undefined>,
  ): Promise<void> {
    if (!isCurrent()) {
      return;
    }
    const container = await boot();
    if (!isCurrent()) {
      return;
    }
    try {
      await sync(container, files);
      if (!isCurrent()) {
        return;
      }

      const packageJson = files["package.json"] ?? "";
      if (installedPackageJson !== packageJson) {
        onStatus(RunStatus.installing);
        output.write("\u001b[2m$ npm install\u001b[0m\r\n");
        const install = await start(container, ["install"]);
        if (!install) {
          return;
        }
        const installCode = await install.exit;
        if (!isCurrent()) {
          return;
        }
        if (installCode !== 0) {
          onStatus(RunStatus.failed);
          output.write(`\r\n\u001b[31mnpm install exited with code ${installCode}\u001b[0m\r\n`);
          return;
        }
        installedPackageJson = packageJson;
      }

      onStatus(RunStatus.running);
      output.write("\u001b[2m$ npm start\u001b[0m\r\n");
      const program = await start(container, ["start"]);
      if (!program) {
        return;
      }
      const code = await program.exit;
      if (!isCurrent()) {
        return;
      }
      current = undefined;
      onStatus(code === 0 ? RunStatus.finished : RunStatus.failed);
      output.write(`\r\n\u001b[2mProcess exited with code ${code}\u001b[0m\r\n`);
    } catch (error) {
      if (!isCurrent()) {
        return;
      }
      onStatus(RunStatus.failed);
      output.write(
        `\r\n\u001b[31m${error instanceof Error ? error.message : String(error)}\u001b[0m\r\n`,
      );
    }
  }

  function stop(): void {
    generation += 1;
    current?.kill();
    current = undefined;
  }

  return { run, stop };
}
