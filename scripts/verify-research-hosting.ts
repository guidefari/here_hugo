import { Effect } from "effect";
import { HostingCheckFailed, verifyResearchHosting } from "./research-hosting";

const verify = Effect.gen(function* () {
  const origin = yield* Effect.try({
    try: () => new URL(Bun.argv[2] ?? "https://research.guidefari.com"),
    catch: () => new HostingCheckFailed({ path: "/", reason: "Invalid origin" }),
  });
  yield* verifyResearchHosting(origin);
});

await Effect.runPromise(verify);
