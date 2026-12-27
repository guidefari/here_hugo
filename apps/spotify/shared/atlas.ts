import { Schema } from "effect";
import { liveFrom } from "../../../packages/spotify-api/listening";
export { countsAsPlay } from "../../../packages/spotify-api/listening";
export { liveFrom };

export const atlasYears = Array.from({ length: 9 }, (_, i) => String(2018 + i));
export const Atlas = Schema.Struct({
  tracks: Schema.Array(Schema.Tuple([Schema.String, Schema.String, Schema.String, Schema.String])),
  rows: Schema.Array(Schema.Tuple([Schema.Int, Schema.Int, Schema.NullOr(Schema.Int), Schema.Int])),
  next: Schema.optionalKey(Schema.NullOr(Schema.String)),
});
export type Atlas = typeof Atlas.Type;
export const decodeAtlas = Schema.decodeUnknownSync(Atlas);
