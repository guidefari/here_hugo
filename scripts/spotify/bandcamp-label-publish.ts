import { Schema } from "effect";
import { BandcampEvidence } from "../../apps/spotify/shared/bandcamp-labels";
import { cloudRequest, musicBindings } from "./cloud-admin";

const proposed = Schema.decodeUnknownSync(BandcampEvidence)(await Bun.stdin.json());
const binding = (await musicBindings()).find((b) => b.name === "CURRENT")?.namespace_id;
if (!binding) {
  throw Error("Music storage missing");
}
const root = `/storage/kv/namespaces/${binding}`;
const key = "bandcamp:labels:v1";
const Keys = Schema.Struct({
  success: Schema.Literal(true),
  result: Schema.Array(Schema.Struct({ name: Schema.String })),
});
const keys = Schema.decodeUnknownSync(Keys)(
  await (await cloudRequest(root + "/keys?prefix=" + key)).json(),
);
const exists = keys.result.some((row) => row.name === key);
const raw = exists ? await (await cloudRequest(root + "/values/" + key)).text() : null;
const current = raw
  ? Schema.decodeUnknownSync(Schema.fromJsonString(BandcampEvidence))(raw)
  : { rows: [] };
if (new Set(proposed.rows.map((row) => row.url)).size !== proposed.rows.length) {
  throw Error("Duplicate release evidence");
}
if (new Set(current.rows.map((row) => row.url)).size !== current.rows.length) {
  throw Error("Duplicate stored release evidence");
}
const rows = new Map(current.rows.map((row) => [row.url, row]));
for (const row of proposed.rows) {
  const saved = rows.get(row.url);
  if (saved && saved.checked > row.checked) {
    throw Error("Older evidence would overwrite current credit");
  }
  rows.set(row.url, row);
}
const result = BandcampEvidence.make({ rows: [...rows.values()] });
console.log({
  reviewed: result.rows.length,
  label: result.rows.filter((row) => row.status === "label").length,
  selfReleased: result.rows.filter((row) => row.status === "self-released").length,
  noLabel: result.rows.filter((row) => row.status === "no-label").length,
  unknown: result.rows.filter((row) => row.status === "unknown").length,
});
if (process.argv[2] === "publish") {
  const currentKeys = Schema.decodeUnknownSync(Keys)(
    await (await cloudRequest(root + "/keys?prefix=" + key)).json(),
  );
  const check = currentKeys.result.some((row) => row.name === key)
    ? await (await cloudRequest(root + "/values/" + key)).text()
    : null;
  if (check !== raw) {
    throw Error("Evidence changed during review");
  }
  const response = await cloudRequest(root + "/values/" + key, {
    method: "PUT",
    body: JSON.stringify(result),
  });
  console.log({ published: response.ok });
}
