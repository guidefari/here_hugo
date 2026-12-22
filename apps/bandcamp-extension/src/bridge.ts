import { reportType } from "./report";
import type { Report } from "./report";

let latest: Partial<Report> | null = null;

const tell = (report: Partial<Report>) => {
  if (chrome.runtime?.id) {
    chrome.runtime.sendMessage(report).catch(() => undefined);
  }
};

window.addEventListener("message", (event: MessageEvent<Partial<Report> | null>) => {
  if (event.source !== window || event.data?.type !== reportType) {
    return;
  }
  latest = event.data;
  tell(latest);
});

// Messages the page posts while it unloads never arrive, so the last word comes from here.
window.addEventListener("pagehide", () => {
  if (latest?.playing) {
    tell({ ...latest, playing: false });
  }
});
