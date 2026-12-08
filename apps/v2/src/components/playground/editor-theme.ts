import dark from "@pierre/theme/pierre-dark";
import light from "@pierre/theme/pierre-light";
import { darkColors, lightColors } from "@here/theme";
import type { ThemeColors } from "@here/theme";
import { shikiToMonaco } from "@shikijs/monaco";
import { createHighlighterCoreSync } from "shiki/core";
import type { ThemeRegistration } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import typescript from "shiki/langs/typescript.mjs";
import type { monaco } from "./monaco-setup";

export type EditorMode = "dark" | "light";

export const editorThemeName = {
  dark: "playground-dark",
  light: "playground-light",
} as const satisfies Record<EditorMode, string>;

const surfaces = {
  dark: { palette: darkColors, surface: darkColors["panel-sunken"] },
  light: { palette: lightColors, surface: "#f8efdc" },
} satisfies Record<EditorMode, { palette: ThemeColors; surface: string }>;

const channel = (value: number) => Math.round(value).toString(16).padStart(2, "0");

export function hexColor(color: string, alpha = 1): string {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex;
    return `#${full.toLowerCase()}${alpha < 1 ? channel(alpha * 255) : ""}`;
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:\s*[/,]\s*([\d.]+))?\s*\)$/.exec(color);
  if (!rgb) throw new Error(`Unsupported editor color ${color}`);
  const [, red, green, blue, opacity] = rgb;
  const combined = Number(opacity ?? 1) * alpha;
  return `#${[red, green, blue].map((value) => channel(Number(value))).join("")}${
    combined < 1 ? channel(combined * 255) : ""
  }`;
}

export function editorColors(mode: EditorMode): Record<string, string> {
  const { palette, surface } = surfaces[mode];
  const panel = palette.panel;
  const border = hexColor(palette["border-strong"]);
  const accent = palette.highlight;
  return {
    "editor.background": surface,
    "editorGutter.background": surface,
    "editorLineNumber.foreground": hexColor(palette.muted),
    "editorLineNumber.activeForeground": hexColor(palette["muted-strong"]),
    "editorCursor.foreground": accent,
    "editor.lineHighlightBackground": hexColor(palette.border, 0.6),
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": hexColor(accent, 0.28),
    "editor.inactiveSelectionBackground": hexColor(accent, 0.16),
    "editor.selectionHighlightBackground": hexColor(accent, 0.14),
    "editor.wordHighlightBackground": hexColor(accent, 0.12),
    "editor.wordHighlightStrongBackground": hexColor(accent, 0.2),
    "editor.findMatchBackground": hexColor(accent, 0.45),
    "editor.findMatchHighlightBackground": hexColor(accent, 0.22),
    "editor.rangeHighlightBackground": hexColor(accent, 0.12),
    "editorLink.activeForeground": accent,
    "editorIndentGuide.background1": hexColor(palette.border),
    "editorIndentGuide.activeBackground1": border,
    "editorWhitespace.foreground": hexColor(palette.border),
    "editorWidget.background": panel,
    "editorWidget.foreground": palette.text,
    "editorWidget.border": border,
    "editorHoverWidget.background": panel,
    "editorHoverWidget.foreground": palette.text,
    "editorHoverWidget.border": border,
    "editorSuggestWidget.background": panel,
    "editorSuggestWidget.foreground": palette.text,
    "editorSuggestWidget.border": border,
    "editorSuggestWidget.selectedBackground": palette.hovercolor,
    "editorSuggestWidget.highlightForeground": accent,
    "list.hoverBackground": palette.hovercolor,
    "list.activeSelectionBackground": palette.hovercolor,
    "list.highlightForeground": accent,
    "input.background": surface,
    "input.foreground": palette.text,
    "input.border": border,
    "focusBorder": accent,
    "widget.shadow": hexColor(palette.shadow),
    "scrollbar.shadow": "#00000000",
    "scrollbarSlider.background": hexColor(palette["border-strong"]),
    "scrollbarSlider.hoverBackground": hexColor(palette.muted),
    "scrollbarSlider.activeBackground": hexColor(palette.muted),
    "editorOverviewRuler.border": "#00000000",
  };
}

function registration(mode: EditorMode): ThemeRegistration {
  const theme = mode === "dark" ? dark : light;
  return {
    name: editorThemeName[mode],
    type: theme.type,
    colors: { ...theme.colors, ...editorColors(mode) },
    tokenColors: theme.tokenColors.map(({ scope, settings }) =>
      scope === undefined
        ? { settings: { ...settings } }
        : { scope: typeof scope === "string" ? scope : [...scope], settings: { ...settings } },
    ),
  };
}

let installed = false;

export function installEditorThemes(api: typeof monaco): void {
  if (installed) return;
  installed = true;
  const highlighter = createHighlighterCoreSync({
    themes: [registration("dark"), registration("light")],
    langs: [typescript],
    engine: createJavaScriptRegexEngine(),
  });
  shikiToMonaco(highlighter, api);
}

export function currentEditorMode(): EditorMode {
  return document.documentElement.dataset["theme"] === "light" ? "light" : "dark";
}
