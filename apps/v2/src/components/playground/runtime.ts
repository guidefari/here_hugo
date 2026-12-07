import { WebContainer } from "@webcontainer/api";
import type { WebContainerProcess } from "@webcontainer/api";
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

let bootPromise: Promise<WebContainer> | undefined;

function bootOnce(): Promise<WebContainer> {
  bootPromise ??= WebContainer.boot({ workdirName: "playground" });
  return bootPromise;
}

async function spawnStreaming(
  container: WebContainer,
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
): Runtime {
  let current: WebContainerProcess | undefined;
  let installedPackageJson: string | undefined;
  let mounted = false;
  let generation = 0;

  async function sync(container: WebContainer, files: Files): Promise<void> {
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

    async function start(container: WebContainer, args: Array<string>) {
      const child = await spawnStreaming(container, "npm", args, output);
      if (!isCurrent()) {
        child.kill();
        return undefined;
      }
      current = child;
      return child;
    }

    onStatus(RunStatus.booting);
    const container = await bootOnce();
    if (!isCurrent()) return;
    try {
      await sync(container, files);

      const packageJson = files["package.json"] ?? "";
      if (installedPackageJson !== packageJson) {
        onStatus(RunStatus.installing);
        output.write("\x1b[2m$ npm install\x1b[0m\r\n");
        const install = await start(container, ["install"]);
        if (!install) return;
        const installCode = await install.exit;
        if (!isCurrent()) return;
        if (installCode !== 0) {
          onStatus(RunStatus.failed);
          output.write(`\r\n\x1b[31mnpm install exited with code ${installCode}\x1b[0m\r\n`);
          return;
        }
        installedPackageJson = packageJson;
      }

      onStatus(RunStatus.running);
      output.write("\x1b[2m$ npm start\x1b[0m\r\n");
      const program = await start(container, ["start"]);
      if (!program) return;
      const code = await program.exit;
      if (!isCurrent()) return;
      current = undefined;
      onStatus(code === 0 ? RunStatus.finished : RunStatus.failed);
      output.write(`\r\n\x1b[2mProcess exited with code ${code}\x1b[0m\r\n`);
    } catch (error) {
      if (!isCurrent()) return;
      onStatus(RunStatus.failed);
      output.write(
        `\r\n\x1b[31m${error instanceof Error ? error.message : String(error)}\x1b[0m\r\n`,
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
