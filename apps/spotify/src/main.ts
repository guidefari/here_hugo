import { BrowserHost } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { App } from "./App";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/fraunces/index.css";
import "./style.css";

const root = document.getElementById("app");
if (root) {
  Layer.launch(BrowserHost.mount(App, {}, root)).pipe(Effect.runFork);
}
