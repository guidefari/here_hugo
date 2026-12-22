import { reportType } from "./report";

window.addEventListener("message", (event) => {
  if (event.source !== window || event.data?.type !== reportType || !chrome.runtime?.id) {
    return;
  }
  chrome.runtime.sendMessage(event.data).catch(() => undefined);
});
