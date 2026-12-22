import { reportType } from "./report";
import type { Report } from "./report";

window.addEventListener("message", (event: MessageEvent<Partial<Report> | null>) => {
  if (event.source !== window || event.data?.type !== reportType || !chrome.runtime?.id) {
    return;
  }
  chrome.runtime.sendMessage(event.data).catch(() => undefined);
});
