import { argv, CryptoHasher } from "bun";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { fingerprint, historyFiles } from "./archive";
import { normalizeEvent } from "./event";
import { prepareLibrary } from "./library";

function prepareHistory(archive: string, output: string) {
  const seen = new Map<string, string>();
  const counts = {
    input: 0,
    track: 0,
    episode: 0,
    duplicates: 0,
    private: 0,
    unknownPrivacy: 0,
    zeroMs: 0,
  };
  for (const { file, records } of historyFiles(archive)) {
    const history: Array<string> = [];
    const duplicates: Array<string> = [];
    const media = file.includes("_Video_") ? "video" : "audio";
    for (const [index, input] of records.entries()) {
      counts.input++;
      const source = `${basename(file)}:${index}`;
      const id = fingerprint(input);
      const original = seen.get(id);
      if (original !== undefined) {
        duplicates.push(JSON.stringify({ source, original, id }));
        counts.duplicates++;
        continue;
      }
      const event = decode(input, source);
      seen.set(id, source);
      counts[event.kind]++;
      if (event.privateSession === true) {
        counts.private++;
      }
      if (event.privateSession === null) {
        counts.unknownPrivacy++;
      }
      if (event.msPlayed === 0) {
        counts.zeroMs++;
      }
      history.push(JSON.stringify({ id, source, media, ...event }));
    }
    for (const [name, lines] of Object.entries({ history, duplicates })) {
      if (lines.length) {
        appendFileSync(join(output, `${name}.ndjson`), `${lines.join("\n")}\n`, { mode: 0o600 });
      }
    }
  }
  if (!counts.input || counts.track + counts.episode + counts.duplicates !== counts.input) {
    throw new Error("History totals do not reconcile");
  }
  return counts;
}

function decode(input: unknown, source: string) {
  try {
    return normalizeEvent(input);
  } catch {
    throw new Error(`Invalid history record at ${source}`);
  }
}

const [, , archive, snapshot] = argv;
if (!archive || !snapshot) {
  throw new Error("Usage: bun scripts/spotify/prepare.ts history.zip soundiiz-directory");
}
const root = join(homedir(), ".local/share/spotify-guidefari");
mkdirSync(root, { recursive: true, mode: 0o700 });
const staging = mkdtempSync(join(root, ".staging-"));
const destination = join(root, `prepared-${basename(staging).slice(-6)}`);
try {
  const archiveSha256 = new CryptoHasher("sha256").update(readFileSync(archive)).digest("hex");
  const library = prepareLibrary(snapshot, staging);
  const history = prepareHistory(archive, staging);
  const report = { archiveSha256, history, library };
  writeFileSync(join(staging, "manifest.json"), JSON.stringify(report, null, 2), { mode: 0o600 });
  renameSync(staging, destination);
  console.log(destination, JSON.stringify({ history, library }));
} finally {
  rmSync(staging, { recursive: true, force: true });
}
