// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import type { ListenerSession } from "../../shared/listener";
import type { ListeningReminder, ListeningReminderPage, MusicTarget } from "../../shared/reminders";
import { mountReminders } from "./index";
import { sleeve } from "./controls";

it("keeps third-party tracking links out of private reminder artwork", () => {
  const blocked = sleeve("https://tracker.example/view", "Album");
  expect(blocked.querySelector("img")).toBeNull();
  expect(blocked.textContent).toBe("A");
  const allowed = sleeve(`https://i.scdn.co/image/${"a".repeat(40)}`, "Track");
  const image = allowed.querySelector("img");
  expect(image?.referrerPolicy).toBe("no-referrer");
  image?.dispatchEvent(new Event("error"));
  expect(allowed.textContent).toBe("T");
});

const title = "A long way home";
const providerId = "0123456789abcdefghijkl";
const url = `https://open.spotify.com/track/${providerId}`;
const target: MusicTarget = {
  kind: "track",
  source: "spotify",
  providerId,
  url,
  title,
  artistName: "Test artist",
  artworkUrl: null,
};
const guest: ListenerSession = { connected: false, csrfToken: "guest-csrf", draftId: null };
const connected: ListenerSession = { connected: true, csrfToken: "connected-csrf", draftId: null };
const date = "2027-01-12T17:15";
const instant = `${date}:00.000Z`;
const draftId = "c3a80157-e285-4c98-83fb-208a0953014b";
const requestId = "f23a6833-0c25-450f-9f6b-18940e65e630";
const receipt = { requestId, reminderId: "row-one" };
const currentTime = Date.parse("2026-12-20T10:00:00Z");

function row(
  id: string,
  revision: number,
  overrides: Partial<ListeningReminder> = {},
): ListeningReminder {
  return {
    id,
    title,
    artistName: target.artistName,
    artworkUrl: null,
    musicUrl: url,
    reminderDate: instant,
    commandRevision: revision,
    delivery: { state: "scheduled" },
    canCancel: true,
    canReschedule: true,
    ...overrides,
  };
}

function page(
  reminders: ReadonlyArray<ListeningReminder>,
  nextCursor: string | null = null,
): ListeningReminderPage {
  return { deliveryEligibility: "allowed", reminders, nextCursor };
}

let cleanup: (() => void) | undefined;
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  sessionStorage.clear();
  document.body.replaceChildren();
});

type Incoming = {
  readonly path: string;
  readonly token: string | null;
  readonly method: string;
  readonly cache: RequestCache | undefined;
  readonly body: unknown;
};

function fixture(
  respond: (request: Incoming) => Response | Promise<Response>,
  clock = () => currentTime,
) {
  const requests: Array<Incoming> = [];
  const navigations: Array<string> = [];
  const ids = [draftId, requestId];
  const root = document.createElement("div");
  document.body.append(root);
  const fetcher: typeof fetch = async (input, init) => {
    const decoded: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    const request = {
      path: String(input),
      token: new Headers(init?.headers).get("X-CSRF-Token"),
      method: init?.method ?? "GET",
      cache: init?.cache,
      body: decoded,
    };
    requests.push(request);
    return respond(request);
  };
  return {
    root,
    requests,
    navigations,
    start(hash: string) {
      cleanup?.();
      history.replaceState(null, "", hash);
      root.innerHTML =
        hash === "#/upcoming"
          ? '<div id="upcoming"></div>'
          : `<button data-remind="${url}" data-title="${title}" data-kind="track">Remind me</button>`;
      cleanup = mountReminders(root, {
        fetcher,
        now: clock,
        uuid: () => ids.shift() ?? crypto.randomUUID(),
        navigate: (destination) => navigations.push(destination),
      });
    },
  };
}

function control(name: string) {
  return [...document.querySelectorAll("button")].find(
    (button) => button.textContent === name && !button.disabled,
  );
}

async function click(name: string) {
  await vi.waitFor(() => expect(control(name)).toBeDefined());
  control(name)?.click();
}

function fill(label: string, value: string) {
  const field = [...document.querySelectorAll("label")].find(
    (node) => node.firstElementChild?.textContent === label,
  );
  const input = field?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea");
  if (!input) {
    throw new Error(`Missing field: ${label}`);
  }
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function enterTime() {
  await vi.waitFor(() =>
    expect(document.querySelector("input[type=datetime-local]")).not.toBeNull(),
  );
  fill("Date and time", date);
  fill("Time zone", "UTC");
}

it("browses anonymously and restores a bound guest draft for explicit confirmation", async () => {
  let session = guest;
  const app = fixture((request) => {
    if (request.path.endsWith("/session")) {
      return Response.json(session);
    }
    if (request.path.endsWith("/music-target")) {
      return Response.json(target);
    }
    if (request.path.endsWith("/start")) {
      return Response.json({ url: "https://goosebumps.fm/authorize" });
    }
    if (request.path.endsWith("/reminders")) {
      return Response.json(receipt);
    }
    return new Response(null, { status: 404 });
  });
  app.start("#/tracks?month=2026-12");
  expect(app.requests).toEqual([]);
  await click("Remind me");
  await enterTime();
  fill("Note (optional)", "Private note");
  await click("Review reminder");
  await click("Connect goosebumps.fm");
  await vi.waitFor(() => expect(app.navigations).toEqual(["https://goosebumps.fm/authorize"]));
  expect(app.requests.find((request) => request.path.endsWith("/start"))).toMatchObject({
    token: guest.csrfToken,
    body: { draftId, returnTo: "#/tracks?month=2026-12" },
  });
  session = { ...connected, draftId };
  app.start("#/tracks?month=2026-12");
  await vi.waitFor(() =>
    expect(document.querySelector("dialog")?.textContent).toContain("Private note"),
  );
  expect(app.requests.some((request) => request.path.endsWith("/reminders"))).toBe(false);
  await click("Schedule reminder");
  await vi.waitFor(() =>
    expect(document.querySelector("dialog h2")?.textContent).toBe("Scheduled"),
  );
  expect(app.requests.find((request) => request.path.endsWith("/reminders"))).toMatchObject({
    method: "POST",
    token: connected.csrfToken,
    cache: "no-store",
    body: { url, notes: "Private note", reminderDate: instant, requestId },
  });
  expect(sessionStorage.length).toBe(0);
});

it("checks an uncertain write and retries its immutable request after the chosen time", async () => {
  let now = Date.parse(instant) - 3_600_000;
  let attempts = 0;
  const app = fixture(
    (request) => {
      if (request.path.endsWith("/session")) {
        return Response.json(connected);
      }
      if (request.path.endsWith("/music-target")) {
        return Response.json(target);
      }
      if (request.path.endsWith(`/requests/${requestId}`)) {
        return Response.json({ kind: "outcome_unknown", requestId }, { status: 503 });
      }
      if (++attempts === 1) {
        return new Response("unreadable response", { status: 502 });
      }
      return Response.json(receipt);
    },
    () => now,
  );
  app.start("#/recent");
  await click("Remind me");
  await enterTime();
  await click("Review reminder");
  await click("Schedule reminder");
  await click("Check status");
  await vi.waitFor(() =>
    expect(app.requests.some((request) => request.path.endsWith(`/requests/${requestId}`))).toBe(
      true,
    ),
  );
  now = Date.parse(instant) + 1000;
  await click("Retry same request");
  await vi.waitFor(() =>
    expect(document.querySelector("dialog h2")?.textContent).toBe("Scheduled"),
  );
  const creates = app.requests.filter((request) => request.path.endsWith("/reminders"));
  expect(creates.map((request) => request.body)).toEqual([
    { requestId, url, reminderDate: instant, notes: null },
    { requestId, url, reminderDate: instant, notes: null },
  ]);
});

it("retains the selected time through a revision conflict and waits for a new confirmation", async () => {
  let revision = 4;
  const app = fixture((request) => {
    if (request.path.endsWith("/session")) {
      return Response.json(connected);
    }
    if (request.path.endsWith("/reschedule")) {
      if (revision === 4) {
        revision = 5;
        return Response.json({ kind: "stale_revision" }, { status: 409 });
      }
      return Response.json({ requestId, reminderId: "row-one" });
    }
    return Response.json(page([row("row-one", revision)]));
  });
  app.start("#/upcoming");
  await click("Reschedule");
  await enterTime();
  await click("Save new time");
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain("Review the latest details");
    expect(control("Save new time")).toBeDefined();
  });
  expect(document.querySelector<HTMLInputElement>("input[type=datetime-local]")?.value).toBe(date);
  const reschedules = () => app.requests.filter((request) => request.path.endsWith("/reschedule"));
  expect(reschedules().map((request) => request.body)).toEqual([
    { requestId: draftId, reminderDate: instant, expectedRevision: 4 },
  ]);
  await click("Save new time");
  await vi.waitFor(() => expect(document.body.textContent).toContain("Reminder rescheduled."));
  expect(reschedules().map((request) => request.body)).toEqual([
    { requestId: draftId, reminderDate: instant, expectedRevision: 4 },
    { requestId, reminderDate: instant, expectedRevision: 5 },
  ]);
});

it("paginates Upcoming and clears private rows before the disconnect response", async () => {
  let session = connected;
  let finishDisconnect: (() => void) | undefined;
  const app = fixture((request) => {
    if (request.path.endsWith("/session")) {
      return Response.json(session);
    }
    if (request.path.endsWith("/disconnect")) {
      return new Promise((resolve) => {
        finishDisconnect = () => {
          session = guest;
          resolve(Response.json(guest));
        };
      });
    }
    const cursor = new URL(request.path, "https://test.example").searchParams.get("cursor");
    return cursor
      ? Response.json(
          page([
            row("row-two", 1, {
              title: "Seldom heard",
              delivery: { state: "failed" },
              canCancel: false,
              canReschedule: false,
            }),
          ]),
        )
      : Response.json(page([row("row-one", 2)], "opaque?cursor=value"));
  });
  app.start("#/upcoming");
  await click("Load more reminders");
  await vi.waitFor(() => expect(document.body.textContent).toContain("Delivery failed"));
  expect(document.querySelectorAll(".reminder-list li")).toHaveLength(2);
  expect(document.querySelectorAll(".reminder-row button")).toHaveLength(2);
  expect(
    app.requests.some((request) => request.path.endsWith("cursor=opaque%3Fcursor%3Dvalue")),
  ).toBe(true);
  await click("Disconnect goosebumps.fm");
  await click("Confirm disconnect");
  await vi.waitFor(() => expect(finishDisconnect).toBeDefined());
  expect(document.body.textContent).not.toContain(title);
  expect(document.body.textContent).not.toContain("Seldom heard");
  finishDisconnect?.();
  await vi.waitFor(() => expect(control("Connect goosebumps.fm")).toBeDefined());
  expect(document.querySelector(".reminder-list")).toBeNull();
});

it("asks for a real album link instead of scheduling the representative track", async () => {
  const app = fixture((request) => {
    if (request.path.endsWith("/session")) {
      return Response.json(guest);
    }
    return Response.json(target);
  });
  app.start("#/albums");
  const action = app.root.querySelector("button");
  if (!action) {
    throw new Error("Missing source action");
  }
  action.dataset.remind = "";
  action.dataset.kind = "album";
  await click("Remind me");
  expect(app.requests).toEqual([]);
  fill("Music link", url);
  await click("Check link");
  await vi.waitFor(() =>
    expect(document.querySelector("dialog")?.textContent).toContain(
      "Choose a link to the album itself.",
    ),
  );
  expect(document.querySelector("input[type=datetime-local]")).toBeNull();
});

it("requires a new time if the chosen instant passes during sign-in", async () => {
  let session = guest;
  let now = Date.parse(instant) - 60_000;
  const app = fixture(
    (request) => {
      if (request.path.endsWith("/session")) {
        return Response.json(session);
      }
      if (request.path.endsWith("/music-target")) {
        return Response.json(target);
      }
      return Response.json({ url: "https://goosebumps.fm/authorize" });
    },
    () => now,
  );
  app.start("#/recent");
  await click("Remind me");
  await enterTime();
  fill("Note (optional)", "Keep this note");
  await click("Review reminder");
  await click("Connect goosebumps.fm");
  await vi.waitFor(() => expect(app.navigations).toHaveLength(1));
  now += 120_000;
  session = { ...connected, draftId };
  app.start("#/recent");
  await vi.waitFor(() =>
    expect(document.querySelector("dialog")?.textContent).toContain(
      "The time you chose has passed.",
    ),
  );
  expect(document.querySelector("textarea")?.value).toBe("Keep this note");
  expect(control("Schedule reminder")).toBeUndefined();
  expect(app.requests.some((request) => request.path.endsWith("/reminders"))).toBe(false);
});

it("sends cancellation only after confirming, with the revision visible in Upcoming", async () => {
  const id = "8f100a74-d305-485c-abf9-373d48bc5a83";
  let cancelled = false;
  const app = fixture((request) => {
    if (request.path.endsWith("/session")) {
      return Response.json(connected);
    }
    if (request.path.endsWith("/cancel")) {
      cancelled = true;
      return Response.json({ requestId: draftId, reminderId: id });
    }
    return Response.json(page(cancelled ? [] : [row(id, 7)]));
  });
  app.start("#/upcoming");
  await click("Cancel");
  expect(app.requests.some((request) => request.path.endsWith("/cancel"))).toBe(false);
  await click("Cancel reminder");
  await vi.waitFor(() => expect(document.body.textContent).toContain("No upcoming reminders."));
  expect(app.requests.find((request) => request.path.endsWith("/cancel"))).toMatchObject({
    path: `/api/listener/reminders/${id}/cancel`,
    token: connected.csrfToken,
    body: { requestId: draftId, expectedRevision: 7 },
  });
});

it("invalidates an outstanding page when the connected account changes", async () => {
  let session = connected;
  let resolvePreviousPage: (() => void) | undefined;
  let decodedPreviousPage = false;
  class LatePage extends Response {
    override async json(): Promise<ListeningReminderPage> {
      decodedPreviousPage = true;
      return page([row("stale-page", 2, { title: "Previous account, late page" })]);
    }
  }
  const app = fixture((request) => {
    if (request.path.endsWith("/session")) {
      return Response.json(session);
    }
    if (request.path.includes("cursor=")) {
      return new Promise((resolve) => {
        resolvePreviousPage = () => resolve(new LatePage());
      });
    }
    if (session !== connected) {
      return Response.json(page([row("other-account", 1, { title: "New account reminder" })]));
    }
    return Response.json(
      page([row("first-account", 1, { title: "Previous account reminder" })], "next"),
    );
  });
  app.start("#/upcoming");
  await click("Load more reminders");
  await vi.waitFor(() => expect(resolvePreviousPage).toBeDefined());
  session = { ...connected, csrfToken: "new-connection-csrf" };
  window.dispatchEvent(new Event("focus"));
  await vi.waitFor(() => expect(document.body.textContent).toContain("New account reminder"));
  resolvePreviousPage?.();
  await vi.waitFor(() => expect(decodedPreviousPage).toBe(true));
  expect(document.body.textContent).not.toContain("Previous account");
});
