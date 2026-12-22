import { Effect, Schema } from "effect";
import { build } from "./settings";
import { LiveStore } from "./state";

const key = "update";
const Attempt = Schema.Struct({ build: Schema.String, skipped: Schema.Array(Schema.String) });
const decodeAttempt = Schema.decodeUnknownOption(Attempt);

export class UpdateFailed extends Schema.TaggedError<UpdateFailed>()("UpdateFailed", {}) {}

const attempt = <A>(work: () => Promise<A>) =>
  Effect.tryPromise({ try: work, catch: () => new UpdateFailed() });

const bandcampTabs = () => {
  const [script] = chrome.runtime.getManifest().content_scripts ?? [];
  return script?.matches ?? [];
};

const lastAttempt = attempt(async () => (await chrome.storage.local.get(key))[key]).pipe(
  Effect.map(decodeAttempt),
);

export const updateWhenQuiet = Effect.fn("Updater.updateWhenQuiet")(function* () {
  const ready = yield* attempt(async () =>
    (await fetch(chrome.runtime.getURL("build.txt"), { cache: "no-store" })).text(),
  );
  if (!ready || ready === build) {
    return;
  }
  const previous = yield* lastAttempt;
  if (previous._tag === "Some" && previous.value.build === ready) {
    return;
  }
  const audible = yield* attempt(() => chrome.tabs.query({ url: bandcampTabs(), audible: true }));
  if (audible.length > 0) {
    return;
  }
  const { skipped } = yield* (yield* LiveStore).read;
  yield* attempt(() => chrome.storage.local.set({ [key]: { build: ready, skipped } }));
  yield* Effect.sync(() => chrome.runtime.reload());
});

const hasOwnPlay = () =>
  String(Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "play")?.value).includes(
    "[native code]",
  );

const reconnect = (tabId: number) =>
  attempt(async () => {
    const target = { tabId };
    await chrome.scripting.executeScript({ target, files: ["bridge.js"] });
    const [page] = await chrome.scripting.executeScript({
      target,
      world: "MAIN",
      func: hasOwnPlay,
    });
    if (page?.result) {
      await chrome.scripting.executeScript({ target, world: "MAIN", files: ["player.js"] });
    }
  }).pipe(Effect.ignore);

// A reload cuts open tabs off and forgets which plays were skipped, so both are put back.
export const resumeAfterUpdate = Effect.fn("Updater.resume")(function* () {
  const previous = yield* lastAttempt;
  if (previous._tag === "Some") {
    const live = yield* LiveStore;
    yield* live.update((state) => ({
      ...state,
      skipped: [...new Set([...previous.value.skipped, ...state.skipped])],
    }));
  }
  const tabs = yield* attempt(() => chrome.tabs.query({ url: bandcampTabs() }));
  yield* Effect.forEach(
    tabs.flatMap(({ id, discarded }) => (id === undefined || discarded ? [] : [id])),
    reconnect,
    { concurrency: 4, discard: true },
  );
});
