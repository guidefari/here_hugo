import { Schema } from "effect";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Catalogue } from "../../apps/spotify/src/playlists";
import source from "../../apps/spotify/src/playlist-catalog.json";
import { cataloguePage } from "./catalogue-page";
import enrichment from "../../apps/spotify/src/playlist-enrichment.json";
import { Enrichment } from "./playlist-enrichment";
import { applyEnrichment } from "./apply-enrichment";

const State = Schema.Struct({
  revision: Schema.Int,
  published: Schema.Int,
  hidden: Schema.Array(Schema.String),
});
const Change = Schema.Struct({ id: Schema.String, visible: Schema.Boolean, revision: Schema.Int });
export function publicProjection(
  catalogue: typeof Catalogue.Type,
  hidden: ReadonlyArray<string>,
  revision: number,
) {
  return {
    capturedAt: catalogue.capturedAt,
    model: catalogue.model,
    enrichmentVersion: catalogue.enrichmentVersion,
    attribution: catalogue.attribution,
    license: catalogue.license,
    revision,
    playlists: catalogue.playlists.filter((p) => !hidden.includes(p.id)),
  };
}
export function catalogueAdmin(
  directory: string,
  publish: (value: ReturnType<typeof publicProjection>) => Promise<void>,
) {
  const catalogue = applyEnrichment(
    Schema.decodeUnknownSync(Catalogue)(source),
    Schema.decodeUnknownSync(Enrichment)(enrichment),
  );
  const path = join(directory, "playlist-visibility.json");
  const token = crypto.randomUUID();
  let queue: Promise<unknown> = Promise.resolve();
  const load = async () => {
    let text: string;
    try {
      text = await readFile(path, "utf8");
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") {
        return { revision: 0, published: 0, hidden: [] };
      }
      throw error;
    }
    return Schema.decodeUnknownSync(Schema.fromJsonString(State))(text);
  };
  const save = async (state: typeof State.Type) => {
    await writeFile(`${path}.next`, JSON.stringify(state), { mode: 0o600 });
    await rename(`${path}.next`, path);
  };
  return {
    async handle(request: Request, origin: string) {
      const url = new URL(request.url);
      if (!url.pathname.startsWith("/api/playlists")) {
        return null;
      }
      const headers = { "Cache-Control": "no-store" };
      if (url.pathname === "/api/playlists" && request.method === "GET") {
        const state = await load();
        const page = cataloguePage(
          { ...catalogue, revision: 0, hidden: state.hidden },
          url.searchParams,
          true,
        );
        if (!page.data) {
          return new Response(null, { status: page.status, headers });
        }
        return Response.json(
          {
            ...page.data,
            revision: state.revision,
            editable: true,
            token,
            hidden: state.hidden,
            dirty: state.revision !== state.published,
          },
          { headers },
        );
      }
      if (
        request.method !== "POST" ||
        request.headers.get("origin") !== origin ||
        request.headers.get("X-Local-Token") !== token ||
        request.headers.get("Content-Type") !== "application/json"
      ) {
        return new Response(null, { status: 403, headers });
      }
      if (
        url.pathname !== "/api/playlists/visibility" &&
        url.pathname !== "/api/playlists/publish"
      ) {
        return new Response(null, { status: 404, headers });
      }
      if (Number(request.headers.get("Content-Length") ?? 0) > 4096) {
        return new Response(null, { status: 413, headers });
      }
      const body = await request.text();
      if (body.length > 4096) {
        return new Response(null, { status: 413, headers });
      }
      const operation = queue
        .catch(() => undefined)
        .then(async () => {
          const state = await load();
          if (url.pathname.endsWith("/visibility")) {
            const change = Schema.decodeUnknownOption(Schema.fromJsonString(Change))(body);
            if (
              change._tag === "None" ||
              !catalogue.playlists.some((p) => p.id === change.value.id)
            ) {
              return new Response(null, { status: 400, headers });
            }
            if (change.value.revision !== state.revision) {
              return new Response(null, { status: 409, headers });
            }
            const hidden = new Set(state.hidden);
            if (change.value.visible) {
              hidden.delete(change.value.id);
            } else {
              hidden.add(change.value.id);
            }
            await save({ ...state, revision: state.revision + 1, hidden: [...hidden] });
          } else {
            const revision = Schema.decodeUnknownOption(
              Schema.fromJsonString(Schema.Struct({ revision: Schema.Int })),
            )(body);
            if (revision._tag === "None" || revision.value.revision !== state.revision) {
              return new Response(null, { status: 409, headers });
            }
            await publish(publicProjection(catalogue, state.hidden, state.revision));
            await save({ ...state, published: state.revision });
          }
          const updated = await load();
          return Response.json(
            {
              revision: updated.revision,
              hidden: updated.hidden,
              dirty: updated.revision !== updated.published,
            },
            { headers },
          );
        });
      queue = operation;
      return operation;
    },
  };
}
