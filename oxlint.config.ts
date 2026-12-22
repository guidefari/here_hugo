import cloudflare from "@cloudflare/oxlint-config";
import { existsSync } from "node:fs";
import { defineConfig } from "oxlint";
import type { OxlintOverride } from "oxlint";

const designTokensPlugin = "./apps/spotify/tools/oxlint/design-tokens/index.ts";
const perfSlopPlugin = "./tools/oxlint/perf-slop/index.ts";
const perfSlop: Array<OxlintOverride> = existsSync(new URL(perfSlopPlugin, import.meta.url))
  ? [
      {
        files: ["apps/**/*.ts", "packages/**/*.ts"],
        jsPlugins: [{ name: "perf-slop", specifier: perfSlopPlugin }],
        rules: {
          "perf-slop/no-sort-before-filter": "error",
          "perf-slop/no-loop-accumulator-copy": "error",
          "perf-slop/no-query-selector-all-in-event-listener": "error",
          "perf-slop/no-spread-search-in-loop": "error",
          "perf-slop/no-intl-constructor-in-loop": "error",
        },
      },
    ]
  : [];
const designTokens: Array<OxlintOverride> = existsSync(new URL(designTokensPlugin, import.meta.url))
  ? [
      {
        files: ["apps/spotify/src/**/*.ts"],
        jsPlugins: [{ name: "design-tokens", specifier: designTokensPlugin }],
        rules: {
          "design-tokens/stylesheet-uses-tokens": "error",
          "design-tokens/inline-style-uses-tokens": "error",
        },
      },
    ]
  : [];

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    "**/dist/**",
    "**/.astro/**",
    "**/.generated/**",
    "**/tools/oxlint/anti-slop/**",
    "**/repos/**",
    "**/.agents/**",
    "**/.claude/**",
    "**/.codex/**",
    "**/.pi/**",
    "public/**",
    "apps/v2/src/components/code-walkthrough/snapshots/day-*/**",
  ],
  options: { typeAware: true },
  overrides: [
    ...designTokens,
    ...perfSlop,
    {
      files: ["**/*.astro"],
      globals: { Astro: "readonly" },
    },
    {
      files: ["**/*.test.ts"],
      rules: {
        "typescript/no-explicit-any": "error",
        "typescript/no-non-null-assertion": "error",
        "typescript/no-unsafe-argument": "error",
        "typescript/no-unsafe-assignment": "error",
        "typescript/no-unsafe-member-access": "error",
      },
    },
    {
      files: [
        "apps/v2/src/components/cancellation-demo/{original,fetch-only,typescript,effect}.ts",
      ],
      rules: { curly: "off", "unicorn/catch-error-name": "off" },
    },
    {
      files: [
        "scripts/**",
        "apps/*/scripts/**",
        "apps/content-cli/src/*main.ts",
        "packages/theme/src/build-css.ts",
      ],
      rules: { "no-console": "off" },
    },
  ],
});
