import type { APIRoute } from "astro";
import { snapshots } from "../../../components/code-walkthrough/snapshots";
import {
  listedSnapshots,
  seriesDays,
} from "../../../components/code-walkthrough/snapshots/listing";
import { getAllEntries } from "../../../lib/content.mjs";

export const GET: APIRoute = async () => {
  const entries: unknown = await getAllEntries();
  const days = seriesDays(entries, "effect-pilled");
  const listed = listedSnapshots(snapshots, days).map(({ id, title }) => ({ id, title }));
  return new Response(JSON.stringify(listed), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
