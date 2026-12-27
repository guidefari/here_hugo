import type { HtmlBuilder } from "../ui-types";
import type { PartId } from "./parts";
import type { Inspection } from "./stage/settings";
import { StudyMessage } from "./study-model";

type Builder = HtmlBuilder<StudyMessage>;

export function inspectionFor(part: PartId | null, open: boolean): Inspection {
  if (!open) {
    return "Assembled";
  }
  switch (part) {
    case "valve-cover":
      return "CoverGasket";
    case "ignition":
      return "Coils";
    default:
      return "Assembled";
  }
}

export function inspectionView(part: PartId | null, open: boolean, h: Builder) {
  if (part !== "valve-cover" && part !== "ignition") {
    return null;
  }
  const cover = part === "valve-cover";
  const action = () => {
    if (cover) {
      return open ? "Seat tappet cover" : "Show gasket location";
    }
    return open ? "Seat coil packs" : "Lift coil packs";
  };
  const description = () => {
    if (!open) {
      return "Assembled position. Open the inspection view to see the sealing and mounting faces.";
    }
    if (cover) {
      return "Engine stopped, cover lifted. Orange highlights the outer gasket and plug-well seals; the real seals are black rubber.";
    }
    return "Engine stopped; cosmetic trim omitted. Coils lift out of the plug wells while the functional valve cover stays fitted. The ignition loom is on the exhaust side, opposite the intake fuel rail.";
  };
  return h.aside
    .class("m54-inspection")
    .attr("aria-label", "Service inspection")
    .children(
      h.strong.children(cover ? "Tappet / valve-cover gasket" : "Coil-pack access"),
      h.p.children(description()),
      h.button
        .class("m54-button")
        .attr("type", "button")
        .attr("aria-pressed", open ? "true" : "false")
        .on("click", () => StudyMessage.ClickedInspection())
        .children(action()),
    );
}
