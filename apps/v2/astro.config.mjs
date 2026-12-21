import { defineConfig } from "astro/config";
import { loadEnv } from "vite";
import { satteri } from "@astrojs/markdown-satteri";
import { fileURLToPath } from "node:url";
import pagefind from "astro-pagefind";
import mermaid from "astro-mermaid";
import tailwindcss from "@tailwindcss/vite";
import { isPlaygroundPath, playgroundIsolationHeaders } from "./src/play-isolation.ts";

const workspaceRoot = fileURLToPath(new URL("../..", import.meta.url));
const markdownPassthroughLayout = fileURLToPath(
  new URL("./src/layouts/MarkdownPassthrough.astro", import.meta.url),
);
const { ASTRO_ALLOWED_HOST: allowedHost, ASTRO_ALLOWED_HOSTS: additionalAllowedHosts = "" } =
  loadEnv(process.env.NODE_ENV ?? "development", workspaceRoot, "");
const allowedHosts = [
  ...(allowedHost ? [allowedHost] : []),
  ...additionalAllowedHosts
    .split(",")
    .map((host) => host.trim())
    .filter((host) => host.length > 0),
];

const playgroundIsolation = {
  name: "playground-cross-origin-isolation",
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const { pathname } = new URL(request.url ?? "/", "http://localhost");
      if (isPlaygroundPath(pathname)) {
        for (const [name, value] of Object.entries(playgroundIsolationHeaders)) {
          response.setHeader(name, value);
        }
      }
      next();
    });
  },
};

export default defineConfig({
  site: "https://guidefari.com",
  output: "static",
  integrations: [
    {
      name: "isolate-dev-dependencies",
      hooks: {
        "astro:config:setup"({ command, updateConfig }) {
          if (command === "dev") {
            updateConfig({ vite: { cacheDir: "node_modules/.vite-dev" } });
          }
        },
      },
    },
    mermaid({
      theme: "neutral",
      autoTheme: true,
    }),
    pagefind(),
  ],
  trailingSlash: "ignore",
  server: {
    host: "localhost",
    port: 1414,
  },
  markdown: {
    processor: satteri({
      features: {
        smartPunctuation: false,
      },
    }),
    syntaxHighlight: "shiki",
    shikiConfig: {
      theme: "solarized-dark",
    },
  },
  vite: {
    build: { sourcemap: true },
    plugins: [tailwindcss(), playgroundIsolation],
    server: {
      allowedHosts,
      fs: {
        allow: [workspaceRoot],
      },
    },
    resolve: {
      alias: [
        "bio",
        "resume",
        "rss",
        "content",
        "effect-course",
        "effect.website",
        "effect.solutions",
        "effect.institute",
      ].map((layout) => ({
        find: new RegExp(`^${layout.replaceAll(".", String.raw`\.`)}$`),
        replacement: markdownPassthroughLayout,
      })),
    },
  },
});
