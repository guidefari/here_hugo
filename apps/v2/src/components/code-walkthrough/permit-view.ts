import type { Html } from "effect/ui/html";
import {
  importMs,
  products,
} from "./snapshots/day-03/22-weighted-imports/simulation/supplier-capacity";
import type { TraceState, TraceSegment } from "./trace-state";

const capacity = 4;
export const permitRows = 7;

function occupiedPermits(trace: TraceState) {
  const slots = new Array<TraceSegment | undefined>(capacity).fill(undefined);
  for (const segment of trace.segments) {
    const product = products.find(({ id }) => String(id) === segment.lane);
    let needed = product?.gallery ? 2 : 1;
    for (let i = 0; i < capacity && needed > 0; i++) {
      const previous = slots[i];
      if (!previous || (previous.end !== null && previous.end <= segment.start)) {
        slots[i] = segment;
        needed--;
      }
    }
  }
  return slots.map((slot) => (slot?.end === null ? slot : undefined));
}

export function permitView<Msg>(h: Html.H<Msg>, trace: TraceState) {
  const started = trace.segments.map(({ lane }) => lane);
  const waiting = trace.lanes.filter((lane) => !started.includes(lane));
  const slots = occupiedPermits(trace);
  const used = slots.filter(Boolean).length;
  const sequence = (label: string, ids: ReadonlyArray<string>) =>
    h.span
      .class("permit-sequence")
      .children(h.span.children(label), ...ids.map((id) => h.span.key(id).children(id)));

  return h.span
    .class("execution-row permit-board")
    .attr("role", "group")
    .attr("aria-label", "Import permits")
    .style({ height: `${permitRows}lh` })
    .children(
      sequence("Waiting", waiting),
      h.span
        .class("permit-summary")
        .attr("role", "status")
        .children(
          trace.settled ? `${started.length} imported` : `${used} of ${capacity} permits in use`,
        ),
      h.span.class("permit-slots").children(
        slots.map((slot, index) => {
          const duration = slot && importMs.get(Number(slot.lane));
          const progress = slot && duration ? Math.min(1, (trace.now - slot.start) / duration) : 0;
          return h.span
            .key(`${index}:${slot?.lane ?? "free"}`)
            .class("permit-slot")
            .attr("data-product", slot?.lane)
            .children(
              slot ? `#${slot.lane}` : "Free",
              h.span.class("permit-progress").style({ transform: `scaleX(${progress})` }),
            );
        }),
      ),
      sequence("Start order", started),
    );
}
