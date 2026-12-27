import { D1, Images, KV, R2, Worker, providers } from "@alchemy.run/cloudflare";
import { RemovalPolicy, Stack } from "alchemy";
import { Build } from "alchemy/Command";
import { map } from "alchemy/Output";
import { Config, Effect, Schema } from "effect";
import type { Redacted } from "effect";
import { existingStateStore } from "./state-store.ts";

const coverArchive = "here-spotify-covers-prod";

export default Stack(
  "here-spotify",
  { providers: providers(), state: existingStateStore },
  Effect.gen(function* () {
    const { stage } = yield* Stack;
    const production = stage === "prod";
    const mode = yield* Config.schema(
      Schema.Literals(["off", "storage", "enabled"]),
      "LISTENER_MODE",
    ).pipe(Config.withDefault("off"));
    const listener =
      mode === "off"
        ? undefined
        : yield* D1.Database("ListenerState", {
            name: `here-spotify-listeners-${stage}`,
            migrations: "./apps/spotify/worker/listener/migrations",
          }).pipe(RemovalPolicy.protect());
    const connection: Record<string, string | Redacted.Redacted<string>> =
      mode === "enabled"
        ? {
            LISTENER_ORIGIN: production
              ? "https://music.guidefari.com"
              : yield* Config.NonEmptyString("LISTENER_ORIGIN"),
            GBFM_CLIENT_ID: yield* Config.NonEmptyString("GBFM_CLIENT_ID"),
            GBFM_CLIENT_SECRET: yield* Config.Redacted("GBFM_CLIENT_SECRET"),
            GBFM_OAUTH_ISSUER: yield* Config.NonEmptyString("GBFM_OAUTH_ISSUER"),
            GBFM_MCP_RESOURCE: yield* Config.NonEmptyString("GBFM_MCP_RESOURCE"),
            LISTENER_ENCRYPTION_KEYS: yield* Config.Redacted("LISTENER_ENCRYPTION_KEYS"),
          }
        : {};
    const bandcampAccess = {
      BANDCAMP_ACCESS_ISSUER: yield* Config.String("BANDCAMP_ACCESS_ISSUER").pipe(
        Config.withDefault(""),
      ),
      BANDCAMP_ACCESS_AUDIENCE: yield* Config.String("BANDCAMP_ACCESS_AUDIENCE").pipe(
        Config.withDefault(""),
      ),
      OWNER_ACCESS_ISSUER: yield* Config.String("OWNER_ACCESS_ISSUER").pipe(Config.withDefault("")),
      OWNER_ACCESS_AUDIENCE: yield* Config.String("OWNER_ACCESS_AUDIENCE").pipe(
        Config.withDefault(""),
      ),
    };
    const build = yield* Build("ListeningRoom", {
      cwd: "apps/spotify",
      command: "bun run build",
      env: { VITE_LISTENING_REMINDERS: String(mode === "enabled") },
      outdir: "dist",
      memo: {
        include: [
          "src/**",
          "shared/**",
          "public/**",
          "../../packages/telemetry/**",
          "../../packages/spotify-api/listening.ts",
          "../../packages/spotify-api/saved-library.ts",
          "../../packages/spotify-api/library-tags.ts",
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
    const covers = production
      ? yield* R2.Bucket("Covers", { name: coverArchive }).pipe(RemovalPolicy.protect())
      : R2.Bucket.lookup({ name: coverArchive });
    const storage = {
      CURRENT: snapshot,
      HISTORY: history,
      COVERS: covers,
      IMAGES: Images.Images("IMAGES"),
      ...bandcampAccess,
    };
    const bindings = listener ? { ...storage, LISTENER_STATE: listener, ...connection } : storage;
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
      observability: {
        enabled: true,
        redactQueryString: true,
        traces: { enabled: true, headSamplingRate: 1, persist: true },
      },
      env: production
        ? {
            ...bindings,
            MONITOR: KV.Namespace.lookup({
              title: "here-music-monitor-Incidents-prod-vxk5h5xbja5twizc",
            }),
          }
        : bindings,
    });
    return { url: site.url };
  }),
);
