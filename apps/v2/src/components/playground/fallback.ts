import { create } from "./dom";
import { snapshotUrl } from "./snapshot";

export function unsupportedReason(): string | undefined {
  if (!window.crossOriginIsolated) {
    return "This browser tab isn't cross-origin isolated, so Node can't boot here.";
  }
  if (typeof SharedArrayBuffer === "undefined") {
    return "This browser doesn't support SharedArrayBuffer, which the in-browser Node runtime needs.";
  }
  return undefined;
}

export function renderFallback(container: HTMLElement, snapshotId: string, reason: string): void {
  container.replaceChildren(
    create("p", { class: "playground-notice-title" }, ["Can't run the code in this browser."]),
    create("p", {}, [reason]),
    create("p", {}, [
      "You can still read and edit every file on the left. Use Clone to download a ZIP with your edits. Extract it, open the extracted directory, and run ",
      create("code", {}, ["npm install && npm start"]),
      " with Node 20 or newer.",
    ]),
    create("p", {}, [
      create("a", { href: snapshotUrl(snapshotId) }, ["View all files as JSON"]),
      ". A recent Chrome, Edge or Firefox on desktop usually works best.",
    ]),
  );
  container.hidden = false;
}
