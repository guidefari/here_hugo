import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { dedupe: ["effect"] },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "browser",
          include: ["src/**/*.test.ts"],
          environment: "happy-dom",
          setupFiles: ["./src/vitest-setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "content",
          include: ["scripts/**/*.test.ts", "performance/**/*.test.ts"],
          environment: "node",
        },
      },
    ],
    server: {
      deps: { inline: ["foldkit", "@foldkit/ui", "@foldkit/devtools"] },
    },
  },
});
