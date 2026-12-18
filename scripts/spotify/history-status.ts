import { Schema } from "effect";
import { cloudRequest, musicBindings } from "./cloud-admin";

const database = (await musicBindings()).find((binding) => binding.name === "HISTORY")?.id;
if (!database) {
  throw new Error("Hosted listening history is not deployed");
}
const Query = Schema.Struct({
  success: Schema.Boolean,
  result: Schema.Array(
    Schema.Struct({ success: Schema.Boolean, results: Schema.Array(Schema.Unknown) }),
  ),
});
const response = Schema.decodeUnknownSync(Query)(
  await (
    await cloudRequest(`/d1/database/${database}/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sql: `SELECT checkpoint_at, started_at, last_success_at, last_failure_at, failure_kind,
        lease_until, coverage_warning_at, (SELECT count(*) FROM listening_plays) AS plays
        FROM history_sync WHERE source = ?`,
        params: ["spotify"],
      }),
    })
  ).json(),
);
if (!response.success || response.result.some((result) => !result.success)) {
  throw new Error("Listening history status unavailable");
}
const State = Schema.Struct({
  checkpoint_at: Schema.NullOr(Schema.Number),
  started_at: Schema.NullOr(Schema.Number),
  last_success_at: Schema.NullOr(Schema.Number),
  last_failure_at: Schema.NullOr(Schema.Number),
  failure_kind: Schema.NullOr(Schema.String),
  lease_until: Schema.Number,
  coverage_warning_at: Schema.NullOr(Schema.Number),
  plays: Schema.Int,
});
const row = response.result[0]?.results[0];
if (!row) {
  console.log(JSON.stringify({ status: "awaiting-first-run", plays: 0 }));
} else {
  const state = Schema.decodeUnknownSync(State)(row);
  let status = "healthy";
  if (state.failure_kind) {
    status = state.failure_kind;
  } else if (!state.last_success_at || Date.now() - state.last_success_at > 900_000) {
    status = "stale";
  }
  console.log(JSON.stringify({ status, ...state }));
}
