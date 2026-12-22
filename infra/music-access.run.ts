import { Access, providers } from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import { Config, Effect, Schema } from "effect";
import { bandcampExtensionCallback, bandcampResource } from "../packages/spotify-api/bandcamp";
import { existingStateStore } from "./state-store.ts";

export default Stack(
  "here-music-access",
  { providers: providers(), state: existingStateStore },
  Effect.gen(function* () {
    const ownerEmail = yield* Config.schema(
      Schema.String.check(Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u)),
      "MUSIC_OWNER_EMAIL",
    );
    const resource = new URL(bandcampResource);
    const application = yield* Access.Application("BandcampPlays", {
      type: "self_hosted",
      name: "Listening room Bandcamp plays",
      domain: `${resource.host}${resource.pathname}`,
      appLauncherVisible: false,
      sessionDuration: "24h",
      oauthConfiguration: {
        enabled: true,
        grant: { accessTokenLifetime: "15m", sessionDuration: "336h" },
        dynamicClientRegistration: {
          enabled: true,
          allowedUris: [bandcampExtensionCallback],
          allowAnyOnLocalhost: false,
          allowAnyOnLoopback: false,
        },
      },
      policies: [{ name: "Owner only", decision: "allow", include: [{ email: ownerEmail }] }],
    });
    const ownerPlayer = yield* Access.Application("OwnerPlayer", {
      type: "self_hosted",
      name: "Listening room owner playback",
      domain: `${resource.host}/api/owner/player`,
      appLauncherVisible: false,
      sessionDuration: "24h",
      policies: [{ name: "Owner only", decision: "allow", include: [{ email: ownerEmail }] }],
    });
    return { audience: application.aud, ownerAudience: ownerPlayer.aud };
  }),
);
