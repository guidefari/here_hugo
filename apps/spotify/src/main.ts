import "@fontsource-variable/archivo/wdth.css";
import "./tokens.css";
import "./base.css";
import "./style.css";
import "./listening.css";
import "./shell.css";
import "./playlists.css";
import "./ui.css";
import "./song-row.css";
import "./credit.css";
import "./library-tags.css";
import { BrowserHost } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { App } from "./App";
import { settleFailedImage } from "./cover-fallback";
import { paintTone } from "./cover-tone";
import { production, remindersEnabled } from "./data";
import { watchPlaylistScroll } from "./playlist-scroll";
import { watchDayKeys } from "./day-keys";
import { watchScroll } from "./scroll-memory";
import { watchBackLinks } from "./back-links";

const isImageElement = Schema.is(Schema.instanceOf(HTMLImageElement));

function startTelemetry() {
  Effect.tryPromise(async () => {
    const { initializeTelemetry } = await import("@here/telemetry");
    initializeTelemetry("spotify");
  }).pipe(Effect.ignore, Effect.runFork);
}

const root = document.getElementById("app");
if (root) {
  const stopWatching = watchPlaylistScroll(root);
  watchDayKeys(document);
  watchScroll(window);
  watchBackLinks(window);
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) {
      stopWatching();
    }
  });
  root.addEventListener(
    "error",
    (event) => {
      if (isImageElement(event.target)) {
        settleFailedImage(event.target);
      }
    },
    true,
  );
  root.addEventListener(
    "load",
    (event) => {
      if (isImageElement(event.target) && event.target.closest(".now-screen, .stand")) {
        paintTone(event.target);
      }
    },
    true,
  );
  Layer.launch(BrowserHost.mount(App, {}, root)).pipe(Effect.runFork);
  let historyRoot: HTMLElement | null = null;
  let historyRequest: AbortController | undefined;
  function syncHistory() {
    const next = document.getElementById("listening-history");
    if (next === historyRoot) {
      return;
    }
    historyRequest?.abort();
    historyRoot = next;
    if (!next) {
      return;
    }
    historyRequest = new AbortController();
    const { signal } = historyRequest;
    next.textContent = "Loading listening history…";
    void import("./history/browser")
      .then(({ mountHistory }) => {
        if (!signal.aborted) {
          mountHistory(next, signal);
        }
      })
      .catch(() => {
        next.textContent = "History could not load. Refresh to try again.";
      });
  }
  const historyObserver = new MutationObserver(syncHistory);
  historyObserver.observe(root, { childList: true, subtree: true });
  syncHistory();
  if (remindersEnabled) {
    let closed = false;
    let dispose: (() => void) | undefined;
    window.addEventListener("pagehide", (event) => {
      if (!event.persisted) {
        closed = true;
        dispose?.();
      }
    });
    Effect.tryPromise(async () => {
      const { mountReminders } = await import("./reminders");
      if (!closed) {
        dispose = mountReminders(root);
      }
    }).pipe(Effect.ignore, Effect.runFork);
  }
  if (production) {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(startTelemetry, { timeout: 3000 });
    } else {
      globalThis.setTimeout(startTelemetry, 1500);
    }
  }
}
