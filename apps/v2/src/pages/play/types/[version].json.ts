import type { APIRoute, GetStaticPaths } from "astro";
import { effectTypeAssets, effectTypesVersion } from "../../../lib/playground-type-assets";

export const getStaticPaths = (() => [
  { params: { version: `effect-${effectTypesVersion}` } },
]) satisfies GetStaticPaths;

export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await effectTypeAssets()), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
