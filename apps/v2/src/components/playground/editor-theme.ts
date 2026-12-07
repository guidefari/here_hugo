import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

const chrome = EditorView.theme({
  "&": {
    height: "100%",
    color: "var(--theme-text)",
    backgroundColor: "var(--theme-panel-sunken)",
    fontSize: "0.875rem",
  },
  ".cm-scroller": {
    fontFamily: 'var(--font-mono, "JetBrains Mono", monospace)',
    lineHeight: "1.6",
  },
  ".cm-content": { caretColor: "var(--theme-highlight)" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--theme-highlight)" },
  "&.cm-focused": { outline: "none" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
    backgroundColor: "var(--theme-hovercolor)",
  },
  ".cm-activeLine": { backgroundColor: "var(--theme-border)" },
  ".cm-gutters": {
    backgroundColor: "var(--theme-panel)",
    color: "var(--theme-muted)",
    borderRight: "1px solid var(--theme-border)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "var(--theme-border)",
    color: "var(--theme-muted-strong)",
  },
  ".cm-matchingBracket": {
    backgroundColor: "var(--theme-border-strong)",
    outline: "none",
  },
  ".cm-tooltip": {
    backgroundColor: "var(--theme-panel)",
    color: "var(--theme-text)",
    border: "1px solid var(--theme-border-strong)",
  },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--theme-hovercolor)",
    color: "var(--theme-text)",
  },
  ".cm-panels": {
    backgroundColor: "var(--theme-panel)",
    color: "var(--theme-text)",
  },
});

const highlighting = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier, tags.controlKeyword], color: "var(--theme-highlight)" },
  { tag: [tags.string, tags.special(tags.string)], color: "var(--theme-accentText)" },
  { tag: [tags.number, tags.bool, tags.null], color: "var(--theme-quote-rule)" },
  {
    tag: [tags.comment, tags.lineComment, tags.blockComment],
    color: "var(--theme-muted)",
    fontStyle: "italic",
  },
  { tag: [tags.typeName, tags.className, tags.namespace], color: "var(--theme-quote-rule)" },
  {
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
    color: "var(--theme-white)",
  },
  { tag: [tags.propertyName, tags.definition(tags.variableName)], color: "var(--theme-text)" },
  { tag: [tags.operator, tags.punctuation], color: "var(--theme-muted-strong)" },
]);

export const editorTheme: Extension = [chrome, syntaxHighlighting(highlighting)];
