import { defineConfig } from "vite";

export default defineConfig({
  define: { __SENTRY_DEBUG__: false },
  build: { outDir: "dist" },
});
