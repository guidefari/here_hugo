import { Result } from "effect";
import type { ListenerSession } from "../../shared/listener";
import type { ReminderDraft, MusicTarget } from "../../shared/reminders";
import { failureMessage } from "./client";
import type { ReminderContext } from "./context";
import { button, element, emptyTime, label, sleeve, status, timeEditor } from "./controls";
import { draftLifetime } from "./draft";
import { zonedTime } from "./time";
import { knownCreditNames } from "../credit-names-client";
import { reminderIdentity } from "./identity";

export type ReminderSource = {
  readonly kind: "track" | "artist" | "album" | "playlist" | null;
  readonly title: string;
  readonly url: string;
};

export function reminderSource(node: HTMLElement): ReminderSource | null {
  const kind = node.dataset.kind;
  if (kind !== "track" && kind !== "artist" && kind !== "album" && kind !== "playlist") {
    return null;
  }
  return {
    kind,
    title: node.dataset.title?.trim() || `Selected ${kind}`,
    url: node.dataset.remind?.trim() ?? "",
  };
}

function targetSummary(item: MusicTarget) {
  return element(
    "div",
    "reminder-music",
    sleeve(item.artworkUrl, item.title),
    reminderIdentity({
      kind: item.kind,
      title: item.title,
      artistName: item.artistName,
      url: item.url,
      newTab: true,
      commaNames: knownCreditNames(),
    }),
  );
}

export function createComposer(context: ReminderContext) {
  const dialog = element("dialog", "reminder-dialog");
  dialog.setAttribute("aria-labelledby", "reminder-composer-title");
  document.body.append(dialog);
  let source: ReminderSource = { kind: null, url: "", title: "" };
  let target: MusicTarget | null = null;
  let time = emptyTime();
  let notes = "";
  let draft: ReminderDraft | null = null;
  let connection: ListenerSession | null = null;
  let busy = false;
  let generation = 0;
  let trigger: HTMLElement | null = null;
  let outcome = "";
  let submitted = false;

  function reset() {
    generation++;
    target = null;
    time = emptyTime();
    notes = "";
    draft = null;
    connection = null;
    busy = false;
    outcome = "";
    submitted = false;
    dialog.replaceChildren();
  }

  function close() {
    if (dialog.open) {
      dialog.close();
    }
    reset();
    const focus = trigger?.isConnected
      ? trigger
      : document.querySelector<HTMLElement>("#upcoming h1");
    focus?.focus();
    trigger = null;
  }

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    if (!busy) {
      close();
    }
  });

  function frame(title: string) {
    const heading = element("h2", "", title);
    heading.id = "reminder-composer-title";
    heading.tabIndex = -1;
    const dismiss = button("Close", close);
    dismiss.disabled = busy;
    dialog.replaceChildren(element("div", "reminder-dialog-header", heading, dismiss));
    if (dialog.open) {
      heading.focus();
    } else {
      dialog.showModal();
    }
  }

  function operate(action: (active: () => boolean) => Promise<void>) {
    if (busy) {
      return;
    }
    const current = generation;
    const active = () => current === generation;
    const fields = dialog.querySelectorAll("fieldset, .reminder-dialog-header button");
    busy = true;
    for (const field of fields) {
      field.setAttribute("disabled", "");
    }
    context.run(async () => {
      try {
        await action(active);
      } finally {
        if (active()) {
          busy = false;
          for (const field of dialog.querySelectorAll("fieldset, .reminder-dialog-header button")) {
            field.removeAttribute("disabled");
          }
        }
      }
    });
  }

  function success(message: string) {
    context.drafts.write(null);
    reset();
    frame("Scheduled");
    const confirmation = status();
    confirmation.textContent = message;
    const upcoming = element("a", "reminder-button reminder-primary", "View Upcoming");
    upcoming.href = "#/upcoming";
    upcoming.addEventListener("click", close);
    dialog.append(confirmation, upcoming);
    context.changed();
  }

  function resolve(url: string) {
    operate(async (active) => {
      const feedback = dialog.querySelector(".reminder-status");
      if (feedback) {
        feedback.textContent = "Checking music link…";
      }
      const session = await context.session();
      if (!active()) {
        return;
      }
      if (Result.isFailure(session)) {
        if (feedback) {
          feedback.textContent = failureMessage(session.failure);
        }
        return;
      }
      const result = await context.api.target(session.success.csrfToken, url);
      if (!active()) {
        return;
      }
      if (Result.isFailure(result)) {
        if (feedback) {
          feedback.textContent = failureMessage(result.failure);
        }
      } else if (source.kind && source.kind !== result.success.kind) {
        if (feedback) {
          feedback.textContent = `Choose a link to the ${source.kind} itself.`;
        }
      } else {
        target = result.success;
        showEdit();
      }
    });
  }

  function showResolve() {
    frame("Remind me");
    const form = element("form");
    const input = element("input");
    input.type = "url";
    input.required = true;
    input.maxLength = 2048;
    input.value = source.url;
    const detail = source.kind
      ? `Use the link to this ${source.kind} on Spotify, Apple Music or goosebumps.fm.`
      : "Paste a Spotify, Apple Music or goosebumps.fm music link.";
    const feedback = status();
    const next = element("button", "reminder-button reminder-primary", "Check link");
    const fields = element("fieldset", "reminder-form", label("Music link", input), feedback, next);
    if (source.title) {
      dialog.append(element("p", "reminder-selected", source.title));
    }
    dialog.append(element("p", "reminder-muted", detail), form);
    form.append(fields);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      resolve(input.value.trim());
    });
  }

  function discard() {
    context.drafts.write(null);
    close();
  }

  function showEdit(message = "") {
    if (!target) {
      return;
    }
    const item = target;
    frame("Remind me");
    const feedback = status();
    feedback.textContent = message;
    const noteInput = element("textarea");
    noteInput.rows = 3;
    noteInput.maxLength = 2000;
    noteInput.value = notes;
    noteInput.addEventListener("input", () => {
      notes = noteInput.value;
    });
    const form = element("form");
    const next = element("button", "reminder-button reminder-primary", "Review reminder");
    form.append(
      element(
        "fieldset",
        "reminder-form",
        timeEditor(time, "reminder-composer-time-zones", (fields) => {
          time = fields;
        }),
        label("Note (optional)", noteInput),
        element("p", "reminder-muted", "Only you can see your reminders and notes."),
        feedback,
        element("div", "reminder-actions", next, button("Discard draft", discard)),
      ),
    );
    dialog.append(targetSummary(item), form);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!time.selected || Date.parse(time.selected) <= context.now()) {
        feedback.textContent =
          "Choose a valid future time. If the clock repeats, choose which occurrence to use.";
        return;
      }
      operate(async (active) => {
        feedback.textContent = "Checking connection…";
        const session = await context.session();
        if (!active()) {
          return;
        }
        if (Result.isFailure(session)) {
          feedback.textContent = failureMessage(session.failure);
          return;
        }
        connection = session.success;
        const now = context.now();
        draft = {
          draftId: draft && draft.expiresAt > now ? draft.draftId : context.uuid(),
          target: item,
          localDateTime: time.localDateTime,
          timeZone: time.timeZone,
          reminderDate: time.selected,
          notes: notes.trim() || null,
          expiresAt: draft && draft.expiresAt > now ? draft.expiresAt : now + draftLifetime,
        };
        if (!connection.connected) {
          context.drafts.write(draft);
        }
        showReview();
      });
    });
  }

  function showReview(message = "") {
    if (!draft) {
      return;
    }
    const reviewed = draft;
    frame("Review reminder");
    const feedback = status();
    feedback.textContent = message || outcome;
    const when = element(
      "time",
      "reminder-when",
      zonedTime(reviewed.reminderDate, reviewed.timeZone),
    );
    when.dateTime = reviewed.reminderDate;
    dialog.append(
      targetSummary(reviewed.target),
      when,
      element("p", "reminder-muted", reviewed.timeZone),
    );
    if (reviewed.notes) {
      dialog.append(element("p", "reminder-note", reviewed.notes));
    }

    const fields = element("fieldset", "reminder-form", feedback);
    const actions = element("div", "reminder-actions");
    fields.append(actions);
    dialog.append(fields);

    if (context.commands.pending) {
      if (!feedback.textContent) {
        feedback.textContent = "A previous request still needs to be checked.";
      }
      const recovery = (retry: boolean) =>
        operate(async (active) => {
          feedback.textContent = "Checking the request…";
          const session = await context.session();
          if (!active()) {
            return;
          }
          if (Result.isFailure(session) || !session.success.connected) {
            feedback.textContent = "Reconnect from Upcoming to check the previous request.";
            return;
          }
          const result = retry
            ? await context.commands.retry(session.success.csrfToken)
            : await context.commands.check();
          if (!active()) {
            return;
          }
          if (Result.isSuccess(result)) {
            success("Your reminder was scheduled.");
          } else if (result.failure.kind === "not_found") {
            showReview(
              "No result for this request in this connection. Review Upcoming before clearing the request.",
            );
          } else {
            showReview(failureMessage(result.failure));
          }
        });
      if (submitted) {
        actions.append(button("Check status", () => recovery(false), true));
        if (context.commands.canRetry) {
          actions.append(button("Retry same request", () => recovery(true)));
        }
      }
      const upcoming = element("a", "reminder-button", "Review Upcoming");
      upcoming.href = "#/upcoming";
      upcoming.addEventListener("click", close);
      actions.append(upcoming);
      return;
    }

    if (connection?.connected) {
      actions.append(
        button(
          "Schedule reminder",
          () => {
            if (Date.parse(reviewed.reminderDate) <= context.now()) {
              showEdit("That time has passed. Choose another time.");
              return;
            }
            operate(async (active) => {
              feedback.textContent = "Scheduling reminder…";
              const session = await context.session();
              if (!active()) {
                return;
              }
              if (Result.isFailure(session)) {
                feedback.textContent = failureMessage(session.failure);
                return;
              }
              if (
                !session.success.connected ||
                session.success.csrfToken !== connection?.csrfToken
              ) {
                connection = session.success;
                showReview("Your connection changed. Review this reminder before scheduling.");
                return;
              }
              if (Date.parse(reviewed.reminderDate) <= context.now()) {
                showEdit("That time has passed. Choose another time.");
                return;
              }
              submitted = !context.commands.pending;
              if (submitted) {
                context.drafts.write(null);
              }
              const result = await context.commands.submit(
                {
                  kind: "create",
                  body: {
                    url: reviewed.target.url,
                    reminderDate: reviewed.reminderDate,
                    notes: reviewed.notes,
                  },
                },
                session.success.csrfToken,
              );
              if (!active()) {
                return;
              }
              if (Result.isSuccess(result)) {
                success("goosebumps.fm will email you a reminder at the scheduled time.");
                return;
              }
              if (
                result.failure.kind === "connect_required" ||
                result.failure.kind === "permission_required"
              ) {
                connection = { ...session.success, connected: false };
              }
              if (result.failure.kind === "invalid_time") {
                showEdit(failureMessage(result.failure));
              } else {
                showReview(failureMessage(result.failure));
              }
            });
          },
          true,
        ),
      );
    } else {
      fields.prepend(
        element(
          "p",
          "reminder-muted",
          "Connect or sign up at goosebumps.fm, then return here to confirm. Nothing is scheduled yet.",
        ),
      );
      actions.append(
        button(
          "Connect goosebumps.fm",
          () =>
            operate(async (active) => {
              feedback.textContent = "Opening goosebumps.fm…";
              if (Date.parse(reviewed.reminderDate) <= context.now()) {
                showEdit("That time has passed. Choose another time.");
                return;
              }
              if (!context.drafts.write(reviewed)) {
                feedback.textContent =
                  "This browser can’t keep your draft through sign-in. Allow session storage and try again.";
                return;
              }
              const session = await context.session();
              if (!active()) {
                return;
              }
              if (Result.isFailure(session)) {
                feedback.textContent = failureMessage(session.failure);
                return;
              }
              const result = await context.connect(session.success, reviewed.draftId);
              if (active() && Result.isFailure(result)) {
                feedback.textContent = failureMessage(result.failure);
              }
            }),
          true,
        ),
      );
    }
    actions.append(
      button("Edit reminder", () => showEdit()),
      button("Discard draft", discard),
    );
  }

  return {
    open(selected: ReminderSource, from: HTMLElement) {
      if (dialog.open) {
        return;
      }
      reset();
      trigger = from;
      source = selected;
      showResolve();
      if (source.url) {
        resolve(source.url);
      }
    },
    restore(stored: ReminderDraft, session: ListenerSession | null, message: string) {
      if (dialog.open) {
        return;
      }
      reset();
      draft = stored;
      target = stored.target;
      notes = stored.notes ?? "";
      time = {
        localDateTime: stored.localDateTime,
        timeZone: stored.timeZone,
        selected: stored.reminderDate,
      };
      connection = session;
      outcome = message;
      if (Date.parse(stored.reminderDate) <= context.now()) {
        showEdit("The time you chose has passed. Choose another time.");
      } else {
        showReview();
      }
    },
    get active() {
      return dialog.open;
    },
    reset() {
      close();
    },
    destroy() {
      close();
      dialog.remove();
    },
  };
}
