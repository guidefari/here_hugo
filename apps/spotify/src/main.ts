import { BrowserHost } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { App } from "./App";
import { production, remindersEnabled } from "./data";
import { mountReminders } from "./reminders";
import "@fontsource-variable/archivo/wdth.css";
import "./tokens.css";
import "./style.css";
import "./listening.css";
import { watchPlaylistScroll } from "./playlist-scroll";

const root = document.getElementById("app");
if (root) {
  const stopWatching = watchPlaylistScroll(root);
  window.addEventListener("pagehide", stopWatching, { once: true });
  root.addEventListener(
    "error",
    (event) => {
      for (const image of root.querySelectorAll("img[srcset]")) {
        if (image === event.target) {
          image.removeAttribute("srcset");
        }
      }
    },
    true,
  );
  Layer.launch(BrowserHost.mount(App, {}, root)).pipe(Effect.runFork);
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
