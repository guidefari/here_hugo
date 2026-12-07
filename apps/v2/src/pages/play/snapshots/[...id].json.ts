import type { APIRoute, GetStaticPaths } from "astro";
import { snapshots } from "../../../components/code-walkthrough/snapshots";
import type { Snapshot } from "../../../components/code-walkthrough/snapshots";

export const getStaticPaths = (() =>
  snapshots.map((snapshot) => ({
    params: { id: snapshot.id },
    props: { snapshot },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ snapshot: Snapshot }> = ({ props }) =>
  new Response(JSON.stringify(props.snapshot), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
