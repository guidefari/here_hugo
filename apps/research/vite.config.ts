import { defineConfig } from "vite";
import { foldkit } from "@foldkit/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import typegpu from "unplugin-typegpu/vite";
import { plugin as effectUiDevTools } from "@effect/ui-devtools/node/DevToolsVite";

export default defineConfig({
  plugins: [
    typegpu(),
    tailwindcss(),
    foldkit({ devToolsMcpPort: 43989 }),
    effectUiDevTools({ port: 43990, dispatch: false, hot: false, overlay: { webMcp: false } }),
  ],
  resolve: { dedupe: ["effect"] },
  build: { sourcemap: true },
  server: { host: "localhost", port: 1415 },
  preview: {
    host: "127.0.0.1",
    port: 1415,
    allowedHosts: ["nixos-desktop.tail2afaf7.ts.net"],
  },
});
