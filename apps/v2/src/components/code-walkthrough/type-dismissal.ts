import { listenForTypeDismissal as sharedListenForTypeDismissal } from "@here/annotated-code";

export const TYPE_DISMISS_EVENT = "walkthrough:dismiss-type";

export function listenForTypeDismissal(root: HTMLElement, dismiss: (key: string) => void) {
  return sharedListenForTypeDismissal(root, dismiss);
}
