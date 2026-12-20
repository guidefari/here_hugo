import { Unavailable } from "./providers.ts";
import type { Provider } from "./providers.ts";

export async function* reply(
  primary: Provider,
  backup: Provider,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  let started = false;
  try {
    for await (const text of primary(signal)) {
      if (!text) continue;
      started = true;
      yield text;
    }
    if (started) return;
  } catch (error) {
    if (started || !(error instanceof Unavailable)) throw error;
  }
  signal.throwIfAborted();
  for await (const text of backup(signal)) {
    if (!text) continue;
    started = true;
    yield text;
  }
  if (!started) throw new Unavailable("Provider returned no text");
}
