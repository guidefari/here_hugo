import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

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
    {
      files: ["apps/spotify/src/**/*.ts"],
      jsPlugins: [
        {
          name: "design-tokens",
          specifier: "./apps/spotify/tools/oxlint/design-tokens/index.ts",
        },
      ],
      rules: {
        "design-tokens/stylesheet-uses-tokens": "error",
        "design-tokens/inline-style-uses-tokens": "error",
      },
    },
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
