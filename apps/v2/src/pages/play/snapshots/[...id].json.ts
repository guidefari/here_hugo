import type { APIRoute, GetStaticPaths } from "astro";
import { spawnSync } from "node:child_process";
import { snapshotDirectory } from "../../../components/playground/clone-command";
import { snapshots } from "../../../components/code-walkthrough/snapshots";
import type { Snapshot } from "../../../components/code-walkthrough/snapshots";

export const getStaticPaths = (() => {
  const tree = spawnSync(
    "git",
    ["ls-tree", "--full-tree", "-r", "--name-only", "origin/main", "--", snapshotDirectory],
    { encoding: "utf8" },
  );
  const paths = new Set(tree.stdout?.split("\n"));
  return snapshots.map((snapshot) => {
    const published =
      tree.status === 0
        ? paths.has(`${snapshotDirectory}/${snapshot.id}/package.json`)
        : import.meta.env.PROD;
    return {
      params: { id: snapshot.id },
      props: { snapshot: published ? snapshot : { ...snapshot, published: false } },
    };
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ snapshot: Snapshot }> = ({ props }) => {
  const { snapshot } = props;
  return new Response(JSON.stringify(snapshot), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
