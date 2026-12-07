import { NetworkError, HttpError } from "./errors.ts";

export async function get(url: string): Promise<Response> {
  const response = await fetch(url).catch((cause: unknown) => {
    throw new NetworkError("Fetch failed", { cause });
  });
  if (!response.ok) throw new HttpError(response.status);
  return response;
}
