import { Schema } from "effect";
import { cloudRequest, musicBindings } from "./cloud-admin";
import { readAtlas } from "../../apps/spotify/worker/atlas";
import { atlasYears } from "../../apps/spotify/shared/atlas";
import { archiveBuilder, SpotifyId } from "../../apps/spotify/worker/recording-archive";
import { Catalogue } from "../../apps/spotify/src/playlists";

const namespace = (await musicBindings()).find((b) => b.name === "CURRENT")?.namespace_id;
if (!namespace) {
  throw new Error("Missing music storage");
}
const base = `/storage/kv/namespaces/${namespace}`;
const get = async (key: string) => (await cloudRequest(`${base}/values/${key}`)).text();
const catalogue = Schema.decodeUnknownSync(Schema.fromJsonString(Catalogue))(
  await get("catalogue:public"),
);
const allowed = new Set(
  catalogue.playlists.filter((p) => !catalogue.hidden?.includes(p.id)).map((p) => p.id),
);
const rows = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Array(Schema.Struct({ playlist: SpotifyId, track: SpotifyId }))),
)(await Bun.stdin.text());
const builder = archiveBuilder();
const covered = new Set<string>();
for (const { playlist, track } of rows) {
  if (!allowed.has(playlist)) {
    continue;
  }
  covered.add(playlist);
  builder.playlist(playlist, track);
}
if (
  !covered.size ||
  catalogue.playlists.some((p) => p.tracks > 0 && allowed.has(p.id) && !covered.has(p.id))
) {
  throw new Error(`Partial playlist export: ${covered.size} covered`);
}
let total = 0;
for (const year of atlasYears) {
  const data = await readAtlas({ get }, year);
  if (!data) {
    throw new Error("Archive unavailable");
  }
  builder.year(data);
  total += data.rows.length;
}
const parts = builder.build();
const writes = Array.from(parts, ([key, part]) => ({ key, value: JSON.stringify(part) }));
console.log({
  total,
  playlists: covered.size,
  parts: writes.length,
  bytes: JSON.stringify(writes).length,
});
if (process.argv[2] === "publish") {
  const response = await cloudRequest(`${base}/bulk`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(writes),
  });
  Schema.decodeUnknownSync(Schema.Struct({ success: Schema.Literal(true) }))(await response.json());
  console.log("Published recording summaries");
}
