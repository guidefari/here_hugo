import { Effect, Schema } from "effect";
import { OwnerPlayerState, PlayerActionResponse } from "../shared/owner-player";
import type { PlayerErrorCode } from "../shared/owner-player";

const storageKey = "listening-room-owner";
const decodeState = Schema.decodeUnknownOption(OwnerPlayerState);
const decodeAction = Schema.decodeUnknownOption(PlayerActionResponse);

export function ownerControlsEnabled(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(storageKey) === "1";
  } catch {
    return false;
  }
}

export function setOwnerControlsEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage === "undefined") {
      return;
    }
    if (enabled) {
      localStorage.setItem(storageKey, "1");
    } else {
      localStorage.removeItem(storageKey);
    }
  } catch {
    // ignore storage errors
  }
}

export type OwnerPlayerLoadResult =
  | { readonly status: "ready"; readonly state: OwnerPlayerState }
  | { readonly status: "denied" }
  | { readonly status: "failed"; readonly error?: PlayerErrorCode };

export function readOwnerPlayer(send: typeof window.fetch = fetch) {
  return Effect.tryPromise(async (signal): Promise<OwnerPlayerLoadResult> => {
    const response = await send("/api/owner/player", {
      credentials: "same-origin",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    });
    if (response.type === "opaqueredirect" || response.status === 401 || response.status === 403) {
      return { status: "denied" };
    }
    if (!response.ok) {
      const parsed = decodeAction(await response.json().catch(() => null));
      return parsed._tag === "Some" && parsed.value.error
        ? { status: "failed", error: parsed.value.error }
        : { status: "failed" };
    }
    const parsed = decodeState(await response.json().catch(() => null));
    return parsed._tag === "Some" ? { status: "ready", state: parsed.value } : { status: "failed" };
  }).pipe(Effect.catch(() => Effect.succeed<OwnerPlayerLoadResult>({ status: "failed" })));
}

export type OwnerPlayerActionKind = "play" | "pause" | "next" | "previous" | "transfer" | "queue";

export function sendOwnerPlayerAction(
  action: OwnerPlayerActionKind,
  payload: {
    readonly uri?: string;
    readonly contextUri?: string;
    readonly deviceId?: string;
    readonly play?: boolean;
  },
  send: typeof window.fetch = fetch,
) {
  return Effect.tryPromise(async (signal): Promise<PlayerActionResponse> => {
    const response = await send(`/api/owner/player/${action}`, {
      method: "POST",
      credentials: "same-origin",
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        "X-Owner-Control": "1",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.any([signal, AbortSignal.timeout(action === "queue" ? 30_000 : 10_000)]),
    });
    if (response.type === "opaqueredirect" || response.status === 401 || response.status === 403) {
      return { ok: false, error: "denied" };
    }
    const parsed = decodeAction(await response.json().catch(() => null));
    if (parsed._tag === "Some") {
      return parsed.value;
    }
    return response.ok ? { ok: true } : { ok: false, error: "unavailable" };
  }).pipe(
    Effect.catch(() => Effect.succeed<PlayerActionResponse>({ ok: false, error: "unavailable" })),
  );
}
