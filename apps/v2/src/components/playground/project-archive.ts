import { strToU8, zipSync } from "fflate";
import type { Files } from "./edits";
import { isSnapshotId } from "./snapshot";

function isSafePath(path: string): boolean {
  return path.split("/").every(
    (part) =>
      part !== "" &&
      part !== "." &&
      part !== ".." &&
      !/[\\:*?"<>|]/.test(part) &&
      Array.from(part).every((character) => {
        const code = character.charCodeAt(0);
        return code > 31 && code !== 127;
      }) &&
      !/[. ]$/.test(part) &&
      !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
  );
}

export function projectArchive(id: string, files: Files): File {
  if (!isSnapshotId(id) || Object.keys(files).some((path) => !isSafePath(path))) {
    throw new Error("Invalid project archive path");
  }

  const folder = id.replace("/", "-");
  const entries = Object.fromEntries(
    Object.entries(files).map(([path, contents]) => [`${folder}/${path}`, strToU8(contents)]),
  );
  const bytes = zipSync(entries);
  return new File([new Uint8Array(bytes)], `${folder}.zip`, { type: "application/zip" });
}

export function downloadProject(id: string, files: Files): void {
  const archive = projectArchive(id, files);
  const url = URL.createObjectURL(archive);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = archive.name;
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
