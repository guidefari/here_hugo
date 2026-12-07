import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import type { ITheme } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import type { RuntimeOutput } from "./runtime";

export interface PlaygroundTerminal extends RuntimeOutput {
  clear(): void;
}

function themeFromPage(element: HTMLElement): ITheme {
  const style = getComputedStyle(element);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    background: read("--play-surface"),
    foreground: read("--theme-text"),
    cursor: read("--theme-highlight"),
    selectionBackground: read("--theme-hovercolor"),
  };
}

export function createTerminal(parent: HTMLElement): PlaygroundTerminal {
  const terminal = new Terminal({
    convertEol: true,
    disableStdin: true,
    cursorBlink: false,
    fontFamily: '"JetBrains Mono", ui-monospace, monospace',
    fontSize: 13,
    scrollback: 5000,
    theme: themeFromPage(parent),
  });
  const fit = new FitAddon();
  terminal.loadAddon(fit);
  terminal.open(parent);

  const refit = () => {
    try {
      fit.fit();
    } catch {
      return;
    }
  };
  refit();
  new ResizeObserver(refit).observe(parent);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    requestAnimationFrame(() => {
      terminal.options.theme = themeFromPage(parent);
    });
  });

  return {
    write: (chunk) => terminal.write(chunk),
    size: () => ({ cols: terminal.cols, rows: terminal.rows }),
    clear: () => terminal.reset(),
  };
}
