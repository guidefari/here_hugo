import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Option, Schema } from "effect";

export const archiveDirectory = join(homedir(), ".local/share/spotify-guidefari");

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ access_token: Schema.NonEmptyString })),
);

export function spotuifyAccess() {
  const file = join(homedir(), "Library/Application Support/spotuify/auth/spotify/token.json");
  const credentials = decode(readFileSync(file, "utf8"));
  if (Option.isNone(credentials)) {
    throw new Error("Spotify login unavailable");
  }
  return credentials.value.access_token;
}
