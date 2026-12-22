import { Room } from "./room";
import type { Message } from "./room";

type Sent = typeof Message.Type;

type NoticeInput = {
  readonly state: "loading" | "empty" | "failed";
  readonly text: string;
  readonly retry?: Sent | null;
  readonly retryLabel?: string;
};

export const Notice = Room.fragment((h, { state, text, retry, retryLabel }: NoticeInput) =>
  h.div
    .class(`notice is-${state}`)
    .attr("role", state === "failed" ? "alert" : "status")
    .children(
      h.p.children(text),
      retry
        ? h.button
            .class("button")
            .on("click", retry)
            .children(retryLabel ?? "Retry")
        : null,
    ),
);

type StatusInput<Status extends string> = {
  readonly status: Status | "ready";
  readonly texts: Readonly<Record<Status, string>>;
  readonly retry: Sent | null;
};

export const StatusNotice = Room.fragment(
  (h, { status, texts, retry }: StatusInput<"loading" | "unavailable" | "syncing" | "failed">) => {
    if (status === "ready") {
      return null;
    }
    const states = { loading: "loading", failed: "failed" } as const;
    return Notice(h, {
      state: status === "loading" || status === "failed" ? states[status] : "empty",
      text: texts[status],
      retry: status === "loading" ? null : retry,
    });
  },
);

type MoreInput = {
  readonly label: string;
  readonly loading: boolean;
  readonly disabled?: boolean;
  readonly auto?: boolean;
  readonly send: Sent;
};

export const ShowMore = Room.fragment((h, { label, loading, disabled, auto, send }: MoreInput) =>
  h.button
    .class("button show-more")
    .attr("data-auto-load", auto === undefined ? undefined : String(auto))
    .disabled(disabled ?? loading)
    .on("click", send)
    .children(loading ? "Loading…" : label),
);
