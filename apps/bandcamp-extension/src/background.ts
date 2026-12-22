import { Effect, Layer, ManagedRuntime, Match, Option, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientError } from "effect/http";
import { Access, SignInFailed, SignInWindow } from "./access";
import { Command } from "./commands";
import type { Reply } from "./commands";
import { NowPlaying } from "./now-playing";
import { Room } from "./room";
import { Heard, Scrobbler } from "./scrobbler";
import { LiveStore, SavedStore } from "./state";
import { resumeAfterUpdate, updateWhenQuiet } from "./updater";

const signInWindow = Layer.sync(SignInWindow, () => ({
  callback: chrome.identity.getRedirectURL(),
  open: (url: string) =>
    Effect.tryPromise({
      try: () => chrome.identity.launchWebAuthFlow({ url, interactive: true }),
      catch: () => new SignInFailed({ step: "authorize" }),
    }).pipe(
      Effect.flatMap((returned) =>
        returned ? Effect.succeed(returned) : new SignInFailed({ step: "authorize" }),
      ),
    ),
}));

const http = Layer.effect(
  HttpClient.HttpClient,
  Effect.map(HttpClient.HttpClient, (client) =>
    HttpClient.transform(client, (response, request) =>
      response.pipe(
        Effect.timeoutOrElse({
          duration: "20 seconds",
          orElse: () =>
            Effect.fail(
              new HttpClientError.HttpClientError({
                reason: new HttpClientError.TransportError({ request, description: "Timed out" }),
              }),
            ),
        }),
        Effect.provideService(HttpClient.TracerPropagationEnabled, false),
      ),
    ),
  ),
).pipe(
  Layer.provide(FetchHttpClient.layer),
  Layer.provide(
    Layer.succeed(FetchHttpClient.RequestInit, { credentials: "omit", cache: "no-store" }),
  ),
);

const stores = Layer.mergeAll(
  SavedStore.layer(chrome.storage.local),
  LiveStore.layer(chrome.storage.session),
);
const services = Scrobbler.layer.pipe(
  Layer.provide(NowPlaying.layer),
  Layer.provide(Room.layer),
  Layer.provide(Access.layer),
  Layer.provide(Layer.mergeAll(signInWindow, http)),
  Layer.provideMerge(stores),
);
const runtime = ManagedRuntime.make(services);

const showBadge = Effect.gen(function* () {
  const { phase } = yield* (yield* Scrobbler).view();
  yield* Effect.promise(async () => {
    await chrome.action.setBadgeBackgroundColor({ color: "#c1201b" });
    await chrome.action.setBadgeText({ text: phase === "signed-out" ? "!" : "" });
  });
});

const run = (work: (scrobbler: Scrobbler["Service"]) => Effect.Effect<unknown, unknown>) =>
  runtime.runPromise(
    Effect.gen(function* () {
      yield* work(yield* Scrobbler);
      yield* showBadge;
    }),
  );

const obey = (command: Command) =>
  run((scrobbler) =>
    Match.value(command.command).pipe(
      Match.when("view", () => Effect.void),
      Match.when("connect", () => scrobbler.connect()),
      Match.when("enable", () => scrobbler.setEnabled(true)),
      Match.when("disable", () => scrobbler.setEnabled(false)),
      Match.when("skip", () => scrobbler.skip()),
      Match.exhaustive,
    ),
  );

let signingIn = 0;
async function answer(command: Command): Promise<Reply> {
  const connecting = command.command === "connect" ? 1 : 0;
  signingIn += connecting;
  const failed = await obey(command).then(
    () => false,
    () => true,
  );
  signingIn -= connecting;
  const view = await runtime.runPromise(
    Effect.gen(function* () {
      return yield* (yield* Scrobbler).view();
    }),
  );
  return { failed, view };
}

const decodeHeard = Schema.decodeUnknownOption(Heard);
const decodeCommand = Schema.decodeUnknownOption(Command);

chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
  if (sender.id !== chrome.runtime.id) {
    return false;
  }
  const heard = decodeHeard(message);
  if (sender.tab && Option.isSome(heard)) {
    run((scrobbler) => scrobbler.hear(heard.value)).then(
      () => respond(true),
      () => respond(false),
    );
    return true;
  }
  const command = decodeCommand(message);
  if (sender.url?.startsWith(chrome.runtime.getURL("")) && Option.isSome(command)) {
    answer(command.value).then(respond, () => respond(null));
    return true;
  }
  return false;
});

const update = () => (signingIn ? undefined : runtime.runPromise(Effect.ignore(updateWhenQuiet())));

chrome.alarms.onAlarm.addListener(() => {
  void run((scrobbler) => scrobbler.flush()).then(update, update);
});
chrome.runtime.onInstalled.addListener(({ reason }) => {
  void chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  void chrome.alarms.create("send-waiting-plays", { periodInMinutes: 5 });
  void runtime.runPromise(Effect.ignore(resumeAfterUpdate()));
  if (reason === "install") {
    void chrome.tabs.create({ url: chrome.runtime.getURL("setup.html") });
  }
});
chrome.runtime.onStartup.addListener(() => {
  void chrome.alarms.create("send-waiting-plays", { periodInMinutes: 5 });
});
