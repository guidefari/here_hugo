import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { defineRule, eslintCompatPlugin } from "@oxlint/plugins";
import { declarationsOf, kindOf, scanStylesheet } from "./scan.ts";

const tokenSheet = "tokens.css";
const cache = new Map<string, ReturnType<typeof scanStylesheet>>();

const scan = (path: string) => {
  const cached = cache.get(path);
  if (cached) {
    return cached;
  }
  const findings = scanStylesheet(readFileSync(path, "utf8"));
  cache.set(path, findings);
  return findings;
};

const stylesheetUsesTokens = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Stylesheets imported by the app must use design tokens for radius, spacing, font size and colour.",
    },
    messages: {
      raw: "{{file}}:{{line}} uses a raw {{kind}} value `{{property}}: {{value}}`. Use a token from src/tokens.css (--radius-*, --space-*, --t-*, colour tokens), adding one there if the scale lacks it.",
      rule: "{{file}}:{{line}} declares `{{property}}`. tokens.css holds only custom properties; put rules in base.css or a component stylesheet.",
    },
  },
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        const source = node.source.value;
        if (typeof source !== "string" || !source.startsWith(".") || !source.endsWith(".css")) {
          return;
        }
        const path = resolve(dirname(context.physicalFilename ?? context.filename), source);
        if (!existsSync(path)) {
          return;
        }
        if (basename(source) === tokenSheet) {
          for (const declaration of declarationsOf(readFileSync(path, "utf8"))) {
            if (!declaration.property.startsWith("--") && declaration.property !== "color-scheme") {
              context.report({
                node,
                messageId: "rule",
                data: { ...declaration, line: String(declaration.line), file: tokenSheet },
              });
            }
          }
          return;
        }
        for (const finding of scan(path)) {
          context.report({
            node,
            messageId: "raw",
            data: { ...finding, line: String(finding.line), file: basename(path) },
          });
        }
      },
    };
  },
});

const cssName = (key: string) => key.replaceAll(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const literal = (node: {
  type: string;
  value?: unknown;
  quasis?: Array<{ value: { cooked: string | null } }>;
}) =>
  node.type === "Literal" && typeof node.value === "string"
    ? node.value
    : node.type === "TemplateLiteral"
      ? (node.quasis ?? []).map((quasi) => quasi.value.cooked ?? "").join("0")
      : null;

const inlineStyleUsesTokens = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Inline styles must not hardcode radius, spacing, font size or colour." },
    messages: {
      raw: "Inline style `{{property}}` hardcodes a {{kind}} value. Use a design token or a class.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type !== "MemberExpression" || callee.property.type !== "Identifier") {
          return;
        }
        if (callee.property.name === "setProperty" && node.arguments.length >= 2) {
          const [name, value] = node.arguments;
          const property = name ? literal(name) : null;
          const text = value ? literal(value) : null;
          const kind = property && text ? kindOf(property, text) : null;
          if (kind && property) {
            context.report({ node, messageId: "raw", data: { property, kind } });
          }
          return;
        }
        const [style] = node.arguments;
        if (callee.property.name !== "style" || style?.type !== "ObjectExpression") {
          return;
        }
        for (const entry of style.properties) {
          if (entry.type !== "Property") {
            continue;
          }
          const key =
            entry.key.type === "Identifier"
              ? entry.key.name
              : entry.key.type === "Literal"
                ? String(entry.key.value)
                : null;
          const text = literal(entry.value);
          const property = key ? cssName(key) : null;
          const kind = property && text ? kindOf(property, text) : null;
          if (kind && property) {
            context.report({ node: entry, messageId: "raw", data: { property, kind } });
          }
        }
      },
    };
  },
});

export default eslintCompatPlugin({
  meta: { name: "design-tokens" },
  rules: {
    "stylesheet-uses-tokens": stylesheetUsesTokens,
    "inline-style-uses-tokens": inlineStyleUsesTokens,
  },
});
