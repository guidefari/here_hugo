import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { TypeSafeClient, TypeSafeDecisionModel } from "@effect/ai-typesafe";
import { Effect, Layer, Redacted, Schema } from "effect";
import type { TraitsConfig } from "traits";
import { codexLanguageModel } from "./scripts/traits-codex.ts";

const client = Layer.unwrap(
  Effect.try({
    try: () => {
      const root = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
      const localKey = () =>
        Schema.decodeUnknownSync(
          Schema.fromJsonString(Schema.Struct({ jev: Schema.NonEmptyString })),
        )(readFileSync(join(root, "chatgpt-cli/config.json"), "utf8")).jev;
      const key = process.env.TYPESAFE_API_KEY?.trim() || localKey().trim();
      return TypeSafeClient.layer({ apiKey: Redacted.make(key) });
    },
    catch: () => new Error("Set TYPESAFE_API_KEY or configure Jev in chatgpt-cli."),
  }),
);

export default {
  layerDecisionModel: TypeSafeDecisionModel.layer({ model: "jev-latest" }).pipe(
    Layer.provide(client),
  ),
  layerLanguageModel: codexLanguageModel,
} satisfies TraitsConfig;
