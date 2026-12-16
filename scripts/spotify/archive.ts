import { CryptoHasher, spawnSync } from "bun";

function unzip(...args: Array<string>) {
  const result = spawnSync(["/usr/bin/unzip", ...args], { maxBuffer: 64 * 1024 * 1024 });
  if (result.exitCode !== 0) {
    throw new Error("Cannot read Spotify archive");
  }
  return result.stdout.toString();
}

export function fingerprint(input: unknown) {
  return new CryptoHasher("sha256").update(JSON.stringify(input)).digest("hex");
}

export function* historyFiles(archive: string) {
  const files = unzip("-Z1", archive)
    .split("\n")
    .filter((name) =>
      /^Spotify Extended Streaming History\/Streaming_History_(Audio|Video)_\d{4}(_\d+)?\.json$/.test(
        name,
      ),
    )
    .sort();
  if (!files.length || new Set(files).size !== files.length) {
    throw new Error("Unexpected history ZIP");
  }
  for (const file of files) {
    const rows: unknown = JSON.parse(unzip("-p", archive, file));
    if (!Array.isArray(rows)) {
      throw new Error("Expected a history array");
    }
    const records: ReadonlyArray<unknown> = rows;
    yield { file, records };
  }
}
