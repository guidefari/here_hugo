import { Schema } from "effect";
import { writeFile } from "node:fs/promises";
import { libraryTagsKey, TagSnapshot } from "../../packages/spotify-api/library-tags";
import { cloudRequest, musicBindings } from "./cloud-admin";

const snapshot = Schema.decodeUnknownSync(TagSnapshot)(
  await Bun.file(".cache/library-tags/snapshot.json").json(),
);
const serialized = JSON.stringify(snapshot);
if (
  !Object.keys(snapshot.subjects).length ||
  new TextEncoder().encode(serialized).length > 20_000_000
) {
  throw new Error("Automatic tag snapshot is empty or too large");
}
if (Object.values(snapshot.subjects).some((entry) => entry.basis === "owner")) {
  throw new Error("Owner corrections do not belong in automatic classification snapshots");
}
console.log(
  JSON.stringify({
    phase: "preview",
    subjects: Object.keys(snapshot.subjects).length,
    generatedAt: snapshot.generatedAt,
    bytes: serialized.length,
  }),
);
if (!process.argv.includes("--publish")) {
  process.exit(0);
}
const namespace = (await musicBindings()).find((b) => b.name === "CURRENT")?.namespace_id;
if (!namespace) {
  throw new Error("Library metadata storage missing");
}
const base = `/storage/kv/namespaces/${namespace}`;
const key = encodeURIComponent(libraryTagsKey);
const listed = Schema.decodeUnknownSync(
  Schema.Struct({
    result: Schema.Array(Schema.Struct({ name: Schema.String })),
  }),
)(await (await cloudRequest(`${base}/keys?prefix=${key}`)).json());
let old: string | null = null;
if (listed.result.some((item) => item.name === libraryTagsKey)) {
  old = await (await cloudRequest(`${base}/values/${key}`)).text();
  Schema.decodeUnknownSync(Schema.fromJsonString(TagSnapshot))(old);
  await writeFile(`.cache/library-tags/backup-${crypto.randomUUID()}.json`, old, { mode: 0o600 });
}
if (old !== null) {
  const current = await (await cloudRequest(`${base}/values/${key}`)).text();
  if (current !== old) {
    throw new Error("Automatic tags changed during publication; stopped without writing");
  }
}
const response = await cloudRequest(`${base}/values/${key}`, { method: "PUT", body: serialized });
Schema.decodeUnknownSync(Schema.Struct({ success: Schema.Literal(true) }))(await response.json());
const stored = Schema.decodeUnknownSync(TagSnapshot)(
  await (await cloudRequest(`${base}/values/${key}`)).json(),
);
if (JSON.stringify(stored) !== serialized) {
  throw new Error("Published tag verification differs; inspect storage before retrying");
}
console.log(
  JSON.stringify({
    phase: "published",
    subjects: Object.keys(stored.subjects).length,
    generatedAt: stored.generatedAt,
  }),
);
