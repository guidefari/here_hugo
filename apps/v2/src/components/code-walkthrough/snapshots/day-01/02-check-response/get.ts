import { HttpError } from "./errors.ts";

export async function get(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new HttpError(response.status);
  return response;
}
