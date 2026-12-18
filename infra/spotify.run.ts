import { D1, KV, Worker, providers } from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import { Build } from "alchemy/Command";
import { map } from "alchemy/Output";
import { Effect } from "effect";
import { existingStateStore } from "./state-store.ts";

export default Stack(
  "here-spotify",
  { providers: providers(), state: existingStateStore },
  Effect.gen(function* () {
    const { stage } = yield* Stack;
    const production = stage === "prod";
    const build = yield* Build("ListeningRoom", {
      cwd: "apps/spotify",
      command: "bun run build",
      outdir: "dist",
      memo: {
        include: [
          "src/**",
          "public/**",
          "../../packages/telemetry/**",
          "../../packages/spotify-api/listening.ts",
          "index.html",
          "package.json",
          "vite.config.ts",
          "../../bun.lock",
        ],
      },
    });
    const hash = map(build.hash, ({ output }) => {
      if (output === undefined) {
        throw new Error("Missing Spotify frontend build");
      }
      return output;
    });
    const snapshot = yield* KV.Namespace("CurrentTrack");
    const history = yield* D1.Database("ListeningHistory", {
      name: `here-spotify-history-${stage}`,
      migrations: "./packages/spotify-api/history-migrations",
    });
    const site = yield* Worker("NowPlaying", {
      name: `here-spotify-${stage}`,
      main: "apps/spotify/worker/index.ts",
      domain: production
        ? { name: "music.guidefari.com", aliases: ["spotify.guidefari.com"] }
        : null,
      workersDev: !production,
      compatibility: { date: "2026-07-11" },
      assets: {
        directory: build.outdir,
        hash,
        runWorkerFirst: ["/api/*"],
        notFoundHandling: "single-page-application",
      },
      crons: production ? ["* * * * *"] : [],
      observability: { enabled: true, redactQueryString: true },
      env: { CURRENT: snapshot, HISTORY: history },
    });
    return { url: site.url };
  }),
);
