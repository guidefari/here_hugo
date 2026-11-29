import * as Alchemy from "alchemy";
import { adopt } from "alchemy/AdoptPolicy";
import { retain } from "alchemy/RemovalPolicy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Command from "alchemy/Command";
import * as Namespace from "alchemy/Namespace";
import * as Output from "alchemy/Output";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";

import { existingStateStore } from "./infra/state-store.ts";

const zoneDomain = "guidefari.com";
const mediaDomain = `media.${zoneDomain}`;
const ogDomain = `og.${zoneDomain}`;
const gpuDomain = `gpu.${zoneDomain}`;
const researchDomain = `research.${zoneDomain}`;
const compatibilityDate = "2026-07-11";

export default Alchemy.Stack(
  "here-hugo",
  {
    providers: Cloudflare.providers(),
    state: existingStateStore,
  },
  Effect.gen(function* () {
    const stack = yield* Alchemy.Stack;
    const isProduction = stack.stage === "prod";

    const site = yield* Effect.gen(function* () {
      const build = yield* Command.Build("Build", {
        cwd: "apps/v2",
        command: "bun run build",
        outdir: "dist",
        memo: {
          include: [
            "src/**",
            "public/**",
            "astro.config.mjs",
            "package.json",
            "../../packages/theme/**",
            "../../packages/telemetry/**",
          ],
        },
      });
      const buildHash = Output.map(build.hash, ({ output }) => {
        if (output === undefined) {
          throw new Error("Site build did not produce an output hash");
        }
        return output;
      });

      return yield* Cloudflare.Worker("Worker", {
        name: isProduction
          ? "here-hugo-prod-siterouterscript"
          : `here-hugo-${stack.stage}-site`,
        main: "apps/v2/src/site-worker.ts",
        domain: isProduction ? zoneDomain : undefined,
        workersDev: !isProduction,
        compatibility: { date: compatibilityDate },
        assets: {
          directory: build.outdir,
          hash: buildHash,
          notFoundHandling: "404-page",
          runWorkerFirst: true,
        },
      });
    }).pipe(Namespace.push("Site"), adopt(isProduction));

    const ogImage = yield* Cloudflare.Worker("OgImage", {
      name: `here-hugo-${stack.stage}-og-image`,
      main: "apps/og-image/dist/here_hugo_og_image/index.js",
      bundle: false,
      domain: isProduction ? ogDomain : undefined,
      workersDev: !isProduction,
      compatibility: { date: compatibilityDate },
      observability: {
        enabled: true,
        logs: {
          enabled: true,
          invocationLogs: true,
        },
      },
    });

    const gpuBuild = yield* Command.Build("GpuBuild", {
      cwd: "apps/gpu",
      command: "bun run build",
      outdir: "dist",
      memo: {
        include: [
          "src/**",
          "public/**",
          "index.html",
          "vite.config.ts",
          "package.json",
          "../../packages/theme/**",
          "../../packages/telemetry/**",
        ],
      },
    });
    const gpuBuildHash = Output.map(gpuBuild.hash, ({ output }) => {
      if (output === undefined) {
        throw new Error("GPU build did not produce an output hash");
      }
      return output;
    });

    const gpu = yield* Cloudflare.Worker("Gpu", {
      name: `here-hugo-${stack.stage}-gpu`,
      main: "apps/gpu/src/site-worker.ts",
      domain: isProduction ? gpuDomain : undefined,
      workersDev: !isProduction,
      compatibility: { date: compatibilityDate },
      assets: {
        directory: gpuBuild.outdir,
        hash: gpuBuildHash,
        notFoundHandling: "single-page-application",
        runWorkerFirst: true,
      },
    }).pipe(retain());

    const researchBuild = yield* Command.Build("ResearchBuild", {
      cwd: "apps/research",
      command: "bun run build",
      outdir: "dist",
      memo: {
        include: [
          "src/**",
          "public/**",
          "scripts/**",
          "index.html",
          "vite.config.ts",
          "tsconfig.json",
          "package.json",
          "../../packages/theme/**",
          "../../packages/telemetry/**",
        ],
      },
    });
    const researchBuildHash = Output.map(researchBuild.hash, ({ output }) => {
      if (output === undefined) {
        throw new Error("Research build did not produce an output hash");
      }
      return output;
    });

    const research = yield* Cloudflare.Worker("Research", {
      name: `here-hugo-${stack.stage}-research`,
      main: "apps/research/src/site-worker.ts",
      domain: isProduction ? researchDomain : undefined,
      workersDev: !isProduction,
      compatibility: { date: compatibilityDate },
      assets: {
        directory: researchBuild.outdir,
        hash: researchBuildHash,
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/gpu", "/gpu/*"],
      },
    });

    const media = yield* Cloudflare.R2.Bucket("Media", {
      name: isProduction
        ? "here-hugo-prod-media"
        : `here-hugo-${stack.stage}-media`,
      domains: isProduction
        ? [{ name: mediaDomain, minTLS: "1.2" }]
        : [],
    }).pipe(Namespace.push("Media"), adopt(isProduction));

    const discordCrosspostDatabase = yield* Cloudflare.D1.Database(
      "DiscordCrosspostDatabase",
      {
        name: `here-hugo-${stack.stage}-discord-crosspost`,
        migrations: "apps/discord-crosspost/migrations",
      },
    );

    yield* Cloudflare.Worker("DiscordCrosspost", {
      name: `here-hugo-${stack.stage}-discord-crosspost`,
      main: "apps/discord-crosspost/src/index.ts",
      workersDev: false,
      compatibility: { date: compatibilityDate },
      crons: ["*/5 * * * *"],
      env: {
        DB: discordCrosspostDatabase,
        DISCORD_WEBHOOK_URL: Config.Redacted("DISCORD_WEBHOOK_URL"),
      },
      observability: {
        enabled: true,
        logs: {
          enabled: true,
          invocationLogs: true,
        },
      },
    });

    return {
      gpuUrl: isProduction ? `https://${researchDomain}/gpu/` : Output.map(gpu.url, (url) => `${url}/gpu/`),
      researchUrl: research.url,
      ogImageUrl: ogImage.url,
      mediaUrl: isProduction ? `https://${mediaDomain}` : undefined,
      url: site.url,
    };
  }),
);
