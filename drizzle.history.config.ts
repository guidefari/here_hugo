import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./packages/spotify-api/history-schema.ts",
  out: "./packages/spotify-api/history-migrations",
});
