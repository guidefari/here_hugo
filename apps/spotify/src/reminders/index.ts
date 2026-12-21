import { Effect, Result, Schema } from "effect";
import { AuthStart } from "../../shared/listener";
import type { ListenerSession } from "../../shared/listener";
import type { ReminderFailure } from "../../shared/reminders";
import { reminderClient } from "./client";
import type { ReminderResult } from "./client";
import { reminderCommands } from "./commands";
import { createComposer, reminderSource } from "./composer";
import type { ReminderContext } from "./context";
import { button, element } from "./controls";
import { draftStore, pendingStore, tabStorage } from "./draft";
import { createUpcoming } from "./upcoming";
import "./reminders.css";

type MountOptions = {
  readonly fetcher?: typeof fetch;
  readonly now?: () => number;
  readonly uuid?: () => string;
  readonly navigate?: (url: string) => void;
};

function primaryLink() {
  const href = new URL(location.href);
  href.hostname = "music.guidefari.com";
  href.search = "";
  const link = element("a", "reminder-button reminder-primary", "Open music.guidefari.com");
  link.href = href.href;
  return link;
}

function isElement(target: EventTarget | null): target is Element {
  return target !== null && Object.prototype.isPrototypeOf.call(Element.prototype, target);
}

export function mountReminders(
  root: HTMLElement = document.getElementById("app") ?? document.body,
  options: MountOptions = {},
) {
  const scope = new AbortController();
  const { signal } = scope;
  const api = reminderClient(options.fetcher ?? ((input, init) => window.fetch(input, init)), {
    signal,
  });
  const now = options.now ?? Date.now;
  const uuid = options.uuid ?? (() => crypto.randomUUID());
  const navigate = options.navigate ?? ((url: string) => location.assign(url));
  const store = tabStorage(window);
  const drafts = draftStore(store);
  const commands = reminderCommands(api, pendingStore(store), now, uuid);
  const alias = location.hostname === "spotify.guidefari.com";
  const connectionEvent = "listening-room-reminder-connection";
  const channel =
    typeof BroadcastChannel === "function" ? new BroadcastChannel(connectionEvent) : null;
  let activeSession: ListenerSession | null = null;
  let sessionRequest: Promise<ReminderResult<ListenerSession>> | null = null;
  let generation = 0;
  let suspended = false;
  let announcedDraftId: string | null = null;

  function resetPrivate() {
    generation++;
    activeSession = null;
    sessionRequest = null;
    commands.clear();
    drafts.write(null);
    composer.reset();
    upcoming.reset(!suspended);
  }

  function session() {
    if (sessionRequest) {
      return sessionRequest;
    }
    const expected = generation;
    sessionRequest = api
      .session()
      .then((result): ReminderResult<ListenerSession> => {
        if (generation !== expected || signal.aborted) {
          return Result.fail({ kind: "connect_required" });
        }
        if (Result.isSuccess(result)) {
          const current = result.success;
          const changed =
            activeSession &&
            (activeSession.connected || current.connected) &&
            (activeSession.csrfToken !== current.csrfToken ||
              activeSession.connected !== current.connected);
          if (changed) {
            resetPrivate();
            return Result.fail({ kind: "connect_required" });
          }
          activeSession = current;
        }
        return result;
      })
      .finally(() => {
        if (generation === expected) {
          sessionRequest = null;
        }
      });
    return sessionRequest;
  }

  const context: ReminderContext = {
    api,
    commands,
    drafts,
    now,
    uuid,
    run(task) {
      Effect.runFork(Effect.promise(task));
    },
    session,
    async connect(current, draftId) {
      const expected = generation;
      const candidate: AuthStart = { draftId, returnTo: location.hash };
      const returnTo = Schema.is(AuthStart)(candidate) ? candidate.returnTo : "#/recent";
      const result = await api.connect(current.csrfToken, { draftId, returnTo });
      if (signal.aborted || generation !== expected || suspended) {
        return Result.fail<ReminderFailure>({ kind: "unavailable" });
      }
      if (Result.isSuccess(result)) {
        navigate(result.success.url);
      }
      return result;
    },
    changed: () => upcoming.changed(),
  };
  const composer = createComposer(context);
  const upcoming = createUpcoming(
    context,
    (from) => composer.open({ kind: null, title: "", url: "" }, from),
    () => {
      channel?.postMessage("disconnected");
      resetPrivate();
    },
  );

  const aliasDialog = element("dialog", "reminder-dialog");
  aliasDialog.setAttribute("aria-labelledby", "reminder-alias-title");
  let aliasHost: HTMLElement | null = null;
  function syncHost() {
    if (suspended) {
      return;
    }
    const host =
      location.hash === "#/upcoming" ? root.querySelector<HTMLElement>("#upcoming") : null;
    if (!alias) {
      upcoming.attach(host);
    } else if (host && aliasHost !== host) {
      host.replaceChildren(
        element(
          "main",
          "listening-home reminder-upcoming",
          element("div", "view-heading", element("h1", "", "Upcoming")),
          element(
            "p",
            "reminder-empty",
            "Open the listening room on its primary address to manage your reminders.",
          ),
          primaryLink(),
        ),
      );
      aliasHost = host;
    }
  }

  function sourceClick(event: MouseEvent) {
    if (!isElement(event.target) || event.defaultPrevented) {
      return;
    }
    const from = event.target.closest<HTMLElement>("[data-remind]");
    if (!from || !root.contains(from)) {
      return;
    }
    const source = reminderSource(from);
    if (!source) {
      return;
    }
    event.preventDefault();
    const menu = from.closest<HTMLElement>("[popover]");
    const opener = menu?.id
      ? root.querySelector<HTMLElement>(`[popovertarget="${CSS.escape(menu.id)}"]`)
      : null;
    if (menu && typeof menu.hidePopover === "function" && menu.matches(":popover-open")) {
      menu.hidePopover();
    }
    if (!alias) {
      composer.open(source, opener ?? from);
    } else if (!aliasDialog.open) {
      const heading = element("h2", "", "Remind me");
      heading.id = "reminder-alias-title";
      aliasDialog.replaceChildren(
        element(
          "div",
          "reminder-dialog-header",
          heading,
          button("Close", () => aliasDialog.close()),
        ),
        element(
          "p",
          "reminder-muted",
          "Open the listening room on its primary address, then choose Remind me again.",
        ),
        primaryLink(),
      );
      document.body.append(aliasDialog);
      aliasDialog.showModal();
    }
  }

  const observer = new MutationObserver(syncHost);
  observer.observe(root, { subtree: true, childList: true });
  root.addEventListener("click", sourceClick, { signal });
  window.addEventListener("hashchange", syncHost, { signal });
  if (channel) {
    channel.onmessage = () => {
      if (activeSession || sessionRequest || composer.active) {
        resetPrivate();
      }
    };
  }
  window.addEventListener(
    "focus",
    () => {
      if (!suspended && !alias && (composer.active || location.hash === "#/upcoming")) {
        context.run(async () => {
          await session();
        });
      }
    },
    { signal },
  );
  window.addEventListener(
    "pagehide",
    () => {
      suspended = true;
      upcoming.reset(false);
      composer.reset();
    },
    { signal },
  );
  function restoreDraft() {
    if (alias) {
      return;
    }
    const draft = drafts.read(now());
    if (draft) {
      const expected = generation;
      context.run(async () => {
        const result = await session();
        if (signal.aborted || suspended || expected !== generation) {
          return;
        }
        if (Result.isFailure(result)) {
          composer.restore(
            draft,
            null,
            "Your draft is still here. Check your connection and try again.",
          );
        } else {
          const current = result.success;
          if (current.connected && current.draftId === draft.draftId) {
            if (announcedDraftId !== draft.draftId) {
              announcedDraftId = draft.draftId;
              channel?.postMessage("changed");
            }
            composer.restore(
              draft,
              current,
              "You’re connected. Confirm this reminder to schedule it.",
            );
          } else {
            const disconnected = { ...current, connected: false };
            composer.restore(
              draft,
              disconnected,
              "Your draft is still here. Connect to goosebumps.fm to schedule it.",
            );
          }
        }
      });
    }
  }

  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) {
        suspended = false;
        syncHost();
        upcoming.changed();
        restoreDraft();
      }
    },
    { signal },
  );

  syncHost();
  restoreDraft();

  return () => {
    scope.abort();
    observer.disconnect();
    channel?.close();
    upcoming.attach(null);
    composer.destroy();
    aliasDialog.remove();
  };
}
