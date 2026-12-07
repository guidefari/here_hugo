import type { APIRoute } from "astro";
import { snapshots } from "../../../components/code-walkthrough/snapshots";

export const GET: APIRoute = () =>
  new Response(JSON.stringify(snapshots.map(({ id, title }) => ({ id, title }))), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
