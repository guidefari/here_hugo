import { currentProfileName } from "alchemy/Auth/Profile";
import { CloudflareApiLive } from "@alchemy.run/cloudflare";
import { STATE_STORE_VERSION } from "@alchemy.run/cloudflare/StateStore/Api";
import { loginWithCloudflare } from "@alchemy.run/cloudflare/StateStore/State";
import { makeHttpStateStore, type HttpStateStoreCredentials } from "alchemy/State/HttpStateStore";
import { State, StateStoreError } from "alchemy/State/State";
import { StateEncryption } from "alchemy/State/StateEncryption";
import { Effect, Layer, Option } from "effect";

export const stateStoreUrl = "https://alchemy-state-store.guideg6.workers.dev";

export const connectExistingStateStore = (credentials: HttpStateStoreCredentials) =>
  Effect.gen(function* () {
    const state = yield* makeHttpStateStore({
      ...credentials,
      id: "existing-cloudflare-http",
    });
    const version = yield* state.getVersion();
    const encryption = yield* Effect.serviceOption(StateEncryption);
    const compatibleLegacyStore =
      STATE_STORE_VERSION === 9 && version === 8 && Option.isNone(encryption);
    if (version !== STATE_STORE_VERSION && !compatibleLegacyStore) {
      return yield* Effect.fail(
        new StateStoreError({
          message: `State store v${version} is incompatible with client v${STATE_STORE_VERSION}. Only v8 without client-side encryption is additionally supported. This repository cannot bootstrap or upgrade the shared store.`,
        }),
      );
    }
    const stacks = yield* state.listStacks();
    if (!stacks.includes("here-hugo")) {
      return yield* Effect.fail(
        new StateStoreError({
          message: "Existing here-hugo state is missing. Refusing to initialize it.",
        }),
      );
    }
    const scope = { stack: "here-hugo", stage: "prod" };
    const resources = yield* state.list(scope);
    if (resources.length === 0) {
      return yield* Effect.fail(
        new StateStoreError({
          message: "Production state is empty. Recovery is required before deployment.",
        }),
      );
    }
    for (const fqn of resources) {
      const resource = yield* state.get({ ...scope, fqn });
      if (!resource) {
        return yield* Effect.fail(
          new StateStoreError({
            message: "A production state record disappeared. Refusing to deploy.",
          }),
        );
      }
    }
    if ((yield* state.getOutput(scope)) === undefined) {
      return yield* Effect.fail(
        new StateStoreError({
          message: "Production output is missing. Recovery is required before deployment.",
        }),
      );
    }
    return state;
  });

const authenticate = Effect.gen(function* () {
  const profile = yield* currentProfileName;
  const credentials = yield* loginWithCloudflare(profile, false);
  if (credentials.url !== stateStoreUrl) {
    return yield* Effect.fail(
      new StateStoreError({
        message: "State store endpoint differs from this repository's existing store.",
      }),
    );
  }
  return yield* connectExistingStateStore(credentials);
});

export const existingStateStore = Layer.effect(
  State,
  Effect.gen(function* () {
    const context = yield* Effect.context<Effect.Services<typeof authenticate>>();
    return yield* Effect.cached(authenticate.pipe(Effect.provideContext(context), Effect.orDie));
  }),
).pipe(Layer.provide(CloudflareApiLive()), Layer.orDie);
