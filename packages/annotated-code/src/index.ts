export { HoverEntry, Line, ProseReference, Token } from "./schema";
export { restingPositions } from "./lines";
export {
  externalLinkAttrs,
  hoverText,
  isExternalHref,
  normalizeHoverKey,
  proseView,
  tokenizeProse,
} from "./prose";
export type { HoverMessages, ProseTokenRef, ProseViewClasses } from "./prose";
export { listenForTypeDismissal, placeTooltip } from "./tooltip";
export type { TooltipSelectors } from "./tooltip";
