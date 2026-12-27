import { Vector3 } from "three";
import type { PerspectiveCamera } from "three";
import type { Inspection } from "./settings";

type Marker = {
  readonly text: string;
  readonly position: readonly [number, number, number];
};

export function createInspectionLabels(host: HTMLElement, camera: PerspectiveCamera) {
  const container = document.createElement("div");
  container.className = "m54-annotations";
  container.hidden = true;
  container.setAttribute("aria-hidden", "true");
  const markers = [0, 1].map(() => {
    const element = document.createElement("span");
    element.className = "m54-marker";
    container.append(element);
    return element;
  });
  host.append(container);
  const projected = new Vector3();
  return {
    show: (inspection: Inspection, anchors: ReadonlyArray<Marker>) => {
      const hidden = inspection === "Assembled";
      if (container.hidden !== hidden) {
        container.hidden = hidden;
      }
      if (container.hidden) {
        return;
      }
      for (const [index, element] of markers.entries()) {
        const marker = anchors[index];
        if (marker === undefined) {
          element.hidden = true;
          continue;
        }
        projected.set(...marker.position).project(camera);
        element.hidden = projected.z < -1 || projected.z > 1;
        element.textContent = marker.text;
        const x = ((projected.x + 1) / 2) * host.clientWidth;
        const y = ((1 - projected.y) / 2) * host.clientHeight;
        element.style.transform = `translate(${x}px, ${y}px)`;
      }
    },
    dispose: () => container.remove(),
  };
}
