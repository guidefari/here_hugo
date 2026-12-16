import { Effect, Fiber, Layer, Queue, Stream } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";
import { EditorTabs } from "./editor-tabs";
import type { PlaygroundEditor, SourceLocation } from "./editor-contract";
import type { FileTreeView } from "./file-tree-view";
import type { Snapshot } from "./snapshot";
import { WorkspaceTools } from "./workspace-tools";
import { WorkspaceRoute, samePosition } from "./workspace-route";
import { SourceUnavailable, WorkspaceSession } from "./workspace-session";
import type { TabSignal, WorkspaceSignal } from "./workspace-session";

export interface WorkspaceToolHosts {
  readonly tools: HTMLElement;
  readonly tabs: HTMLElement;
}

const nextFrame = Effect.callback<void>((resume) => {
  const frame = requestAnimationFrame(() => resume(Effect.void));
  return Effect.sync(() => cancelAnimationFrame(frame));
});

function broadcast<A>() {
  const listeners = new Set<(event: A) => void>();
  return {
    emit: (event: A) => {
      for (const listener of listeners) {
        listener(event);
      }
    },
    stream: (initial: () => ReadonlyArray<A>) =>
      Stream.callback<A>(
        Effect.fnUntraced(function* (queue) {
          const listener = (event: A) => {
            Queue.offerUnsafe(queue, event);
          };
          yield* Effect.acquireRelease(
            Effect.sync(() => {
              listeners.add(listener);
              for (const event of initial()) {
                listener(event);
              }
            }),
            () =>
              Effect.sync(() => {
                listeners.delete(listener);
              }),
          );
        }),
      ),
  };
}

function revealActiveTab(host: HTMLElement) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const strip = host.querySelector<HTMLElement>(".playground-tabs");
      const tab = strip?.querySelector<HTMLElement>("[data-active]");
      if (!strip || !tab) {
        return;
      }
      const start = tab.offsetLeft;
      const end = start + tab.offsetWidth;
      if (start < strip.scrollLeft) {
        strip.scrollLeft = start;
      } else if (end > strip.scrollLeft + strip.clientWidth) {
        strip.scrollLeft = end - strip.clientWidth;
      }
    }),
  );
}

export function mountWorkspaceTools(
  hosts: WorkspaceToolHosts,
  snapshot: Snapshot,
  editor: PlaygroundEditor,
  tree: FileTreeView,
) {
  if (location.pathname === "/play/") {
    const canonical = new URL(location.href);
    canonical.pathname = "/play";
    history.replaceState(history.state, "", canonical);
  }
  const signals = broadcast<WorkspaceSignal>();
  const tabSignals = broadcast<TabSignal>();
  let applyingRoute = false;
  const focusInput = (selector: string) =>
    nextFrame.pipe(
      Effect.andThen(
        Effect.sync(() => {
          const input = hosts.tools.querySelector<HTMLInputElement>(selector);
          input?.focus();
          input?.select();
        }),
      ),
    );
  const layer = Layer.succeed(WorkspaceSession, {
    open: (location) =>
      Effect.tryPromise({
        try: async (signal) => {
          if (location.path.startsWith("node_modules/")) {
            await editor.ready;
          }
          signal.throwIfAborted();
          const current = editor.location();
          if (current && samePosition(current, location)) {
            return current;
          }
          applyingRoute = true;
          try {
            if (!editor.open(location.path, location)) {
              throw new Error("Source file not found");
            }
            const actual = editor.location();
            if (!actual) {
              throw new Error("Source position unavailable");
            }
            return actual;
          } finally {
            applyingRoute = false;
          }
        },
        catch: () =>
          new SourceUnavailable({
            message: `Cannot open ${location.path}. Choose a file from the explorer.`,
          }),
      }),
    openFile: (path) =>
      Effect.sync(() => {
        editor.open(path);
        editor.focus();
      }),
    focusSearch: focusInput("#playground-project-query"),
    focusFiles: nextFrame.pipe(Effect.andThen(Effect.sync(() => tree.openFileSearch()))),
    focusEditor: Effect.sync(() => editor.focus()),
    signals: signals.stream(() => []),
    tabSignals: tabSignals.stream(() => {
      const current = editor.location();
      return current ? [{ _tag: "Navigated", path: current.path }] : [];
    }),
  });
  const routing = BrowserRouter.layer({
    routes: WorkspaceRoute,
    focus: false,
    scroll: false,
    announce: false,
    restore: false,
  });
  const tools = BrowserHost.mount(
    WorkspaceTools,
    Router.props(WorkspaceRoute).pipe(
      Effect.map((props) => ({
        ...props,
        files: editor.contents(),
        entry: snapshot.entry,
        snapshot: snapshot.id,
      })),
    ),
    hosts.tools,
  );
  const tabs = BrowserHost.mount(
    EditorTabs,
    { original: snapshot.files, files: editor.contents(), snapshot: snapshot.id },
    hosts.tabs,
  );
  const fiber = Layer.mergeAll(tools, tabs).pipe(
    Layer.provide(layer),
    Layer.provide(routing),
    Layer.launch,
    Effect.runFork,
  );
  const unsubscribe = editor.onNavigate((location) => {
    tabSignals.emit({ _tag: "Navigated", path: location.path });
    revealActiveTab(hosts.tabs);
    if (!applyingRoute) {
      signals.emit({ _tag: "OpenedEditor", location });
    }
  });
  return {
    changed: () => {
      const files = editor.contents();
      signals.emit({ _tag: "ChangedFiles", files });
      tabSignals.emit({ _tag: "ChangedFiles", files });
    },
    movedCursor: (location: SourceLocation) => signals.emit({ _tag: "MovedCursor", location }),
    destroy: () => {
      unsubscribe();
      Effect.runFork(Fiber.interrupt(fiber));
    },
  };
}
