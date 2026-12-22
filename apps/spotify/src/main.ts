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
import { BrowserHost } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { App } from "./App";
import { settleFailedImage } from "./cover-fallback";
import { paintTone } from "./cover-tone";
import { production, remindersEnabled } from "./data";
import { mountReminders } from "./reminders";
import { watchPlaylistScroll } from "./playlist-scroll";
import { watchDayKeys } from "./day-keys";
import { watchScroll } from "./scroll-memory";
import { watchBackLinks } from "./back-links";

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
      for (const image of root.querySelectorAll("img")) {
        if (image === event.target) {
          settleFailedImage(image);
        }
      }
    },
    true,
  );
  root.addEventListener(
    "load",
    (event) => {
      for (const image of root.querySelectorAll<HTMLImageElement>(".now-screen img")) {
        if (image === event.target) {
          paintTone(image);
        }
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
    const dispose = mountReminders(root);
    window.addEventListener("pagehide", (event) => {
      if (!event.persisted) {
        dispose();
      }
    });
  }
  if (production) {
    Effect.tryPromise(async () => {
      const { initializeTelemetry } = await import("@here/telemetry");
      initializeTelemetry("spotify");
    }).pipe(Effect.ignore, Effect.runFork);
  }
}
