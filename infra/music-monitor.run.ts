import { Email, KV, Worker, providers } from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import { Config, Effect, Redacted } from "effect";
import { existingStateStore } from "./state-store.ts";

export default Stack(
  "here-music-monitor",
  { providers: providers(), state: existingStateStore },
  Effect.gen(function* () {
    const { stage } = yield* Stack;
    const recipient = yield* Config.Redacted("MUSIC_ALERT_RECIPIENT");
    const state = yield* KV.Namespace("Incidents");
    const mail = Email.SendEmail("Alerts", {
      destinationAddress: Redacted.value(recipient),
      allowedSenderAddresses: ["uptime@guidefari.com"],
    });
    yield* Worker("Watch", {
      name: `here-music-monitor-${stage}`,
      main: "apps/spotify/worker/monitor/index.ts",
      workersDev: false,
      compatibility: { date: "2026-07-11" },
      crons: stage === "prod" ? ["* * * * *"] : [],
      observability: {
        enabled: true,
        redactQueryString: true,
        traces: { enabled: true, headSamplingRate: 1, persist: true },
      },
      env: { STATE: state, MAIL: mail, RECIPIENT: recipient },
    });
    return { state: state.namespaceId };
  }),
);
