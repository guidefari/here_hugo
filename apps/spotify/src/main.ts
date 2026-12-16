import { BrowserHost } from "@effect/ui/html";
import { initializeTelemetry } from "@here/telemetry";
import { Effect, Layer } from "effect";
import { App } from "./App";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/fraunces/index.css";
import "./style.css";

if (location.hostname === "spotify.guidefari.com") {
  initializeTelemetry("spotify");
}
const root = document.getElementById("app");
if (root) {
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
}
