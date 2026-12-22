import { Result } from "effect";
import type { ListenerSession } from "../../shared/listener";
import type {
  ListeningReminder,
  ListeningReminderPage,
  ReminderFailure,
} from "../../shared/reminders";
import { connectionRequired, failureMessage } from "./client";
import type { ReminderContext } from "./context";
import { button, element, emptyTime, sleeve, status, timeEditor } from "./controls";
import type { TimeFields } from "./controls";
import { zonedTime } from "./time";
import { knownCreditNames } from "../credit-names-client";
import { reminderIdentity, reminderKind } from "./identity";

type Edit =
  | { readonly kind: "reschedule"; readonly id: string; fields: TimeFields }
  | { readonly kind: "cancel"; readonly id: string };

function deliveryMessage(delivery: ListeningReminder["delivery"]) {
  switch (delivery.state) {
    case "scheduled":
      return "Scheduled";
    case "sending":
      return "Sending";
    case "sent":
      return "Sent";
    case "cancelled":
      return "Cancelled";
    case "failed":
      return "Delivery failed";
    case "paused":
      switch (delivery.reason) {
        case "verify_email":
          return "Paused: verify your email on goosebumps.fm";
        case "notifications_disabled":
          return "Paused: check your goosebumps.fm notification settings";
        case "recipient_suppressed":
          return "Paused: your address can’t receive reminder emails";
        case "account_unavailable":
          return "Paused: your goosebumps.fm account is unavailable";
      }
  }
}

export function createUpcoming(
  context: ReminderContext,
  openComposer: (button: HTMLElement) => void,
  disconnected: () => void,
) {
  let host: HTMLElement | null = null;
  let view: HTMLElement | null = null;
  let content: HTMLElement | null = null;
  let feedback: HTMLElement | null = null;
  let session: ListenerSession | null = null;
  let page: ListeningReminderPage | null = null;
  let edit: Edit | null = null;
  let busy = false;
  let loading = false;
  let generation = 0;
  let failure: ReminderFailure | null = null;
  let message = "";
  let confirmDisconnect = false;
  let confirmClear = false;
  let failedCursor: string | null = null;

  function clear() {
    generation++;
    session = null;
    page = null;
    edit = null;
    busy = false;
    loading = false;
    failure = null;
    message = "";
    confirmDisconnect = false;
    confirmClear = false;
    failedCursor = null;
    content?.replaceChildren();
    if (feedback) {
      feedback.textContent = "";
    }
  }

  function report(error: ReminderFailure) {
    failure = error;
    message = failureMessage(error);
    if (connectionRequired(error.kind)) {
      page = null;
      edit = null;
    }
  }

  async function fetchPage(cursor: string | null, active: () => boolean) {
    loading = true;
    failure = null;
    failedCursor = null;
    render();
    const current = await context.session();
    if (!active()) {
      return;
    }
    if (Result.isFailure(current)) {
      page = null;
      report(current.failure);
      return;
    }
    session = current.success;
    if (!session.connected) {
      page = null;
      edit = null;
      return;
    }
    const result = await context.api.page(cursor);
    if (!active()) {
      return;
    }
    if (Result.isFailure(result)) {
      failedCursor = cursor;
      report(result.failure);
      return;
    }
    const previous = cursor ? (page?.reminders ?? []) : [];
    page = {
      ...result.success,
      reminders: [
        ...new Map([...previous, ...result.success.reminders].map((row) => [row.id, row])).values(),
      ],
    };
    if (cursor) {
      message = "";
    }
  }

  function operate(
    action: (active: () => boolean) => Promise<void>,
    pendingMessage = "",
    focus?: string,
  ) {
    if (busy || !view) {
      return;
    }
    const current = generation;
    const previousFocus = document.activeElement;
    const ownedFocus = view.contains(previousFocus);
    const active = () => current === generation && view !== null;
    busy = true;
    if (pendingMessage) {
      message = pendingMessage;
    }
    render();
    context.run(async () => {
      try {
        await action(active);
      } finally {
        if (active()) {
          busy = false;
          loading = false;
          render();
          if (ownedFocus && document.activeElement === document.body) {
            const next = focus ? view?.querySelector<HTMLElement>(focus) : null;
            (next ?? view?.querySelector<HTMLElement>("h1"))?.focus();
          }
        }
      }
    });
  }

  function refresh(cursor: string | null = null) {
    operate(
      (active) => fetchPage(cursor, active),
      cursor ? "Loading more reminders…" : "",
      cursor ? "[data-reminder-more]" : undefined,
    );
  }

  function setEdit(next: Edit | null) {
    edit = next;
    message = "";
    render();
    const selector = next ? ".reminder-edit input, .reminder-edit button" : ".reminder-list button";
    view?.querySelector<HTMLElement>(selector)?.focus();
  }

  function change(row: ListeningReminder, intent: Edit) {
    const expectedRevision = row.commandRevision;
    const reminderDate = intent.kind === "reschedule" ? intent.fields.selected : "";
    if (
      intent.kind === "reschedule" &&
      (!reminderDate || Date.parse(reminderDate) <= context.now())
    ) {
      message = "Choose a valid future time. If the clock repeats, choose which occurrence to use.";
      const feedback = view?.querySelector("[data-reminder-feedback]");
      if (feedback) {
        feedback.textContent = message;
      }
      return;
    }
    operate(
      async (active) => {
        const current = await context.session();
        if (!active()) {
          return;
        }
        if (Result.isFailure(current)) {
          report(current.failure);
          return;
        }
        if (!current.success.connected || current.success.csrfToken !== session?.csrfToken) {
          report({ kind: "connect_required" });
          return;
        }
        if (intent.kind === "reschedule" && Date.parse(reminderDate) <= context.now()) {
          report({ kind: "invalid_time" });
          return;
        }
        const command =
          intent.kind === "reschedule"
            ? { kind: intent.kind, id: row.id, body: { expectedRevision, reminderDate } }
            : { kind: intent.kind, id: row.id, body: { expectedRevision } };
        const result = await context.commands.submit(command, current.success.csrfToken);
        if (!active()) {
          return;
        }
        if (Result.isSuccess(result)) {
          message = intent.kind === "reschedule" ? "Reminder rescheduled." : "Reminder cancelled.";
          edit = null;
          await fetchPage(null, active);
        } else {
          report(result.failure);
          if (
            result.failure.kind === "stale_revision" ||
            result.failure.kind === "delivery_started" ||
            result.failure.kind === "not_found"
          ) {
            await fetchPage(null, active);
          }
        }
      },
      intent.kind === "reschedule" ? "Rescheduling reminder…" : "Cancelling reminder…",
      ".reminder-edit input",
    );
  }

  function rowView(row: ListeningReminder) {
    const date = element("time", "reminder-when", zonedTime(row.reminderDate));
    date.dateTime = row.reminderDate;
    const delivery = element("p", "reminder-delivery", deliveryMessage(row.delivery));
    delivery.dataset.state = row.delivery.state;
    const item = element(
      "li",
      "reminder-row",
      element(
        "div",
        "reminder-music",
        sleeve(row.artworkUrl, row.title),
        reminderIdentity({
          kind: reminderKind(row.musicUrl),
          title: row.title,
          artistName: row.artistName,
          url: row.musicUrl,
          commaNames: knownCreditNames(),
        }),
      ),
      element("div", "reminder-row-time", date, delivery),
    );

    if (edit?.id === row.id && !context.commands.pending) {
      const intent = edit;
      const allowed = intent.kind === "reschedule" ? row.canReschedule : row.canCancel;
      if (allowed) {
        const form = element("form", "reminder-edit");
        const submit = element(
          "button",
          "reminder-button reminder-primary",
          intent.kind === "reschedule" ? "Save new time" : "Cancel reminder",
        );
        const description =
          intent.kind === "reschedule"
            ? timeEditor(intent.fields, "reminder-reschedule-time-zones", (fields) => {
                intent.fields = fields;
              })
            : element("p", "", `Cancel the reminder for ${row.title}?`);
        form.append(
          element(
            "fieldset",
            "reminder-form",
            description,
            element(
              "div",
              "reminder-actions",
              submit,
              button("Go back", () => setEdit(null)),
            ),
          ),
        );
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          change(row, intent);
        });
        item.append(form);
        return item;
      }
    }
    const actions = element("div", "reminder-actions reminder-row-actions");
    if (row.canReschedule) {
      const reschedule = button("Reschedule", () =>
        setEdit({ kind: "reschedule", id: row.id, fields: emptyTime() }),
      );
      reschedule.setAttribute("aria-label", `Reschedule ${row.title}`);
      reschedule.disabled = context.commands.pending;
      actions.append(reschedule);
    }
    if (row.canCancel) {
      const cancel = button("Cancel", () => setEdit({ kind: "cancel", id: row.id }));
      cancel.setAttribute("aria-label", `Cancel reminder for ${row.title}`);
      cancel.disabled = context.commands.pending;
      actions.append(cancel);
    }
    item.append(actions);
    return item;
  }

  function recovery() {
    const recover = (retry: boolean) =>
      operate(async (active) => {
        const current = await context.session();
        if (!active()) {
          return;
        }
        if (Result.isFailure(current)) {
          report(current.failure);
          return;
        }
        if (!current.success.connected) {
          report({ kind: "connect_required" });
          return;
        }
        const result = retry
          ? await context.commands.retry(current.success.csrfToken)
          : await context.commands.check();
        if (!active()) {
          return;
        }
        if (Result.isSuccess(result)) {
          edit = null;
          message = "Change confirmed.";
          await fetchPage(null, active);
        } else if (result.failure.kind === "not_found") {
          message =
            "No result for this request in this connection. Review Upcoming before clearing the request.";
        } else {
          report(result.failure);
        }
      }, "Checking the previous request…");
    const controls = element(
      "div",
      "reminder-actions",
      button("Check status", () => recover(false), true),
    );
    if (context.commands.canRetry) {
      controls.append(button("Retry same request", () => recover(true)));
    }
    if (confirmClear) {
      controls.append(
        button("Clear request", () => {
          context.commands.clear();
          confirmClear = false;
          message = "Request cleared from this tab.";
          render();
        }),
        button("Keep request", () => {
          confirmClear = false;
          render();
        }),
      );
    } else {
      controls.append(
        button("Clear after reviewing Upcoming", () => {
          confirmClear = true;
          render();
        }),
      );
    }
    const explanation = confirmClear
      ? "Only clear this request after checking Upcoming or goosebumps.fm. The original change may already have gone through."
      : "A change is still unconfirmed. Check its status before making another change.";
    return element("div", "reminder-recovery", element("p", "", explanation), controls);
  }

  function connectionControls(current: ListenerSession) {
    if (!current.connected || (failure && connectionRequired(failure.kind))) {
      const connect = button(
        "Connect goosebumps.fm",
        () =>
          operate(async (active) => {
            const result = await context.connect(current, null);
            if (active() && Result.isFailure(result)) {
              report(result.failure);
            }
          }, "Opening goosebumps.fm…"),
        true,
      );
      return element(
        "div",
        "reminder-connection",
        element("p", "", "Connect to see and manage your private reminders."),
        connect,
      );
    }
    const disconnect = button(
      confirmDisconnect ? "Confirm disconnect" : "Disconnect goosebumps.fm",
      () => {
        if (!confirmDisconnect) {
          confirmDisconnect = true;
          render();
          view?.querySelector<HTMLElement>(".reminder-connection button")?.focus();
          return;
        }
        page = null;
        edit = null;
        operate(async (active) => {
          const result = await context.api.disconnect(current.csrfToken);
          if (!active()) {
            return;
          }
          confirmDisconnect = false;
          if (Result.isSuccess(result)) {
            disconnected();
          } else {
            report(result.failure);
          }
        }, "Disconnecting…");
      },
    );
    const controls = element("div", "reminder-actions", disconnect);
    if (confirmDisconnect) {
      controls.append(
        button("Stay connected", () => {
          confirmDisconnect = false;
          render();
          view?.querySelector<HTMLElement>(".reminder-connection button")?.focus();
        }),
      );
    }
    return element(
      "div",
      "reminder-connection",
      element(
        "p",
        "reminder-muted",
        "Disconnecting here won’t cancel reminders already scheduled on goosebumps.fm. Manage access to this app from your goosebumps.fm account.",
      ),
      controls,
    );
  }

  function render() {
    if (!view || !content || !feedback) {
      return;
    }
    const heading = element("h1", "", "Upcoming");
    heading.tabIndex = -1;
    const add = button("Remind me", () => openComposer(add), true);
    const title = element("div", "view-heading reminder-view-heading", heading);
    if (session?.connected) {
      title.append(add);
    }
    feedback.textContent = loading && !page ? "Loading upcoming reminders…" : message;
    const nodes: Array<HTMLElement> = [];
    if (
      context.commands.pending &&
      session?.connected &&
      !(failure && connectionRequired(failure.kind))
    ) {
      nodes.push(recovery());
    }
    if (page) {
      if (page.deliveryEligibility !== "allowed") {
        nodes.push(
          element("p", "reminder-eligibility", failureMessage({ kind: page.deliveryEligibility })),
        );
      }
      if (!page.reminders.length) {
        nodes.push(
          element(
            "p",
            "reminder-empty",
            "No upcoming reminders. Choose Remind me on music you want to hear later.",
          ),
        );
      } else {
        const list = element("ol", "reminder-list", ...page.reminders.map(rowView));
        nodes.push(list);
      }
      if (page.nextCursor && !failure) {
        const cursor = page.nextCursor;
        const more = button("Load more reminders", () => {
          message = "";
          refresh(cursor);
        });
        more.dataset.reminderMore = "";
        more.dataset.autoLoad = "true";
        nodes.push(more);
      }
    }
    if (failure && !connectionRequired(failure.kind) && (!page || failedCursor !== null)) {
      nodes.push(
        button(
          "Try again",
          () => {
            message = "";
            refresh(failedCursor);
          },
          true,
        ),
      );
    }
    if (session) {
      nodes.push(connectionControls(session));
    }
    content.replaceChildren(title, feedback, ...nodes);
    view.setAttribute("aria-busy", String(busy));
    if (busy) {
      for (const control of view.querySelectorAll("button, fieldset")) {
        control.setAttribute("disabled", "");
      }
    }
  }

  return {
    attach(next: HTMLElement | null) {
      if (host === next && (!view || view.parentElement === next)) {
        return;
      }
      if (host !== next) {
        clear();
      }
      host = next;
      if (!host) {
        view?.remove();
        view = null;
        content = null;
        feedback = null;
        return;
      }
      if (view?.parentElement !== host) {
        feedback = status();
        feedback.dataset.reminderFeedback = "";
        content = element("div");
        view = element("main", "listening-home reminder-upcoming", content);
        view.tabIndex = -1;
        host.replaceChildren(view);
      }
      if (!session && !busy) {
        refresh();
      } else {
        render();
      }
    },
    changed() {
      if (view && !busy) {
        refresh();
      }
    },
    reset(visible = true) {
      clear();
      if (visible && view) {
        refresh();
      }
    },
  };
}
