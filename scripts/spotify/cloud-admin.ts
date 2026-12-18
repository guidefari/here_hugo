import { Schema } from "effect";

const config = Schema.decodeUnknownSync(
  Schema.Struct({
    account: Schema.NonEmptyString,
    token: Schema.NonEmptyString,
  }),
)({ account: process.env.CLOUDFLARE_ACCOUNT_ID, token: process.env.CLOUDFLARE_API_TOKEN });
const root = `https://api.cloudflare.com/client/v4/accounts/${config.account}`;
export async function cloudRequest(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${config.token}`);
  const response = await fetch(`${root}${path}`, {
    ...options,
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(
      `Cloudflare administration failed (${response.status}); verify state before retrying writes`,
    );
  }
  return response;
}
const Settings = Schema.Struct({
  result: Schema.Struct({
    bindings: Schema.Array(
      Schema.Struct({
        name: Schema.String,
        namespace_id: Schema.optionalKey(Schema.String),
        id: Schema.optionalKey(Schema.String),
      }),
    ),
  }),
});
export async function musicBindings() {
  return Schema.decodeUnknownSync(Settings)(
    await (await cloudRequest("/workers/scripts/here-spotify-prod/settings")).json(),
  ).result.bindings;
}
