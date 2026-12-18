import { BrowserHost } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { App } from "./App";
import { production } from "./data";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/fraunces/index.css";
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
  if (production) {
    Effect.tryPromise(async () => {
      const { initializeTelemetry } = await import("@here/telemetry");
      initializeTelemetry("spotify");
    }).pipe(Effect.ignore, Effect.runFork);
  }
}
