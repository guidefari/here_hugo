import { NetworkError, HttpError } from "./errors.ts";

export async function getWithRetry(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url).catch((cause: unknown) => {
        throw new NetworkError("Fetch failed", { cause });
      });
      if (!response.ok) throw new HttpError(response.status);
      return response;
    } catch (error) {}
  }
}
