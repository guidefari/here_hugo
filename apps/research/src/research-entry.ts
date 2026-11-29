import { Router } from "@effect/ui";
import { BrowserHost, BrowserRouter } from "@effect/ui/html";
import { Cause, Effect, Layer } from "effect";
import { initializeTelemetry, reportCrash } from "@here/telemetry";
import reports from "../.generated/reports.json";
import { ResearchApp } from "./app";
import "./styles/global.css";
import { locationHref, ResearchRoutes } from "./routes";

initializeTelemetry("research");

const root = document.getElementById("root");

if (root !== null) {
  const props = Router.Router.use((router) => Effect.succeed({
    reports,
    initialUrl: locationHref(router.location()),
  }));
  BrowserHost.mount(ResearchApp, props, root).pipe(
    Layer.provide(BrowserRouter.layer({ routes: ResearchRoutes, focus: false })),
    Layer.launch,
    Effect.tapCause((cause) => Effect.sync(() => reportCrash(new Error(Cause.pretty(cause))))),
    Effect.runFork,
  );
}
