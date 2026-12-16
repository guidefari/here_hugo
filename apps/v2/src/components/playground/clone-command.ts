import { isSnapshotId } from "./snapshot";

export const snapshotDirectory = "apps/v2/src/components/code-walkthrough/snapshots";

export function cloneCommand(id: string): string | undefined {
  if (!isSnapshotId(id)) {
    return undefined;
  }
  const folder = id.replace("/", "-");
  const path = `${snapshotDirectory}/${id}`;
  return [
    `git clone --depth 1 --filter=blob:none --no-checkout https://github.com/guidefari/here_hugo.git ${folder}`,
    `cd ${folder}`,
    `git sparse-checkout set --no-cone /${path}/`,
    "git checkout",
    `cd ${path}`,
  ].join(" && ");
}
