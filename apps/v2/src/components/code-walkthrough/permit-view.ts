import type { Html } from "effect/ui/html";
import { alice, bob, requestMs } from "./snapshots/day-03/23-shared-limit/simulation/api";
import type { TraceState } from "./trace-state";

export const permitRows = 7;

export function permitView<Msg>(h: Html.H<Msg>, trace: TraceState) {
  const shared = trace.scenario === "imports-shared";
  const requests = trace.segments.filter((part) => part.kind === "work");
  const active = requests.filter((part) => part.end === null).length;
  const peak = Math.max(
    0,
    ...requests.map(
      ({ start }) =>
        requests.filter((part) => part.start <= start && (part.end ?? Infinity) > start).length,
    ),
  );
  const user = (name: string, ids: ReadonlyArray<number>) =>
    h.span.class("permit-slots").children(
      h.span.children(name),
      ...ids.map((id) => {
        const part = trace.segments.findLast((entry) => entry.lane === String(id));
        const running = part?.kind === "work" && part.end === null;
        const progress =
          part?.kind === "work"
            ? Math.min(1, ((part.end ?? trace.now) - part.start) / requestMs)
            : 0;
        const status = !part
          ? `#${id}`
          : part.kind === "wait"
            ? "Waiting"
            : running
              ? "Fetching"
              : part.interrupted
                ? "Cancelled"
                : "Done";
        return h.span
          .key(String(id))
          .class("permit-slot")
          .attr("aria-label", `Product ${id}: ${status}`)
          .attr("data-active", running ? "" : undefined)
          .children(
            status,
            h.span.class("permit-progress").style({ transform: `scaleX(${progress})` }),
          );
      }),
    );
  return h.span
    .class("execution-row permit-board")
    .attr("role", "group")
    .attr("aria-label", "Product requests")
    .style({ height: `${permitRows}lh` })
    .children(
      h.span
        .class("permit-summary")
        .attr("role", "status")
        .children(
          trace.settled
            ? `Peak: ${peak} simultaneous requests`
            : shared
              ? `${active} of 3 permits in use`
              : `${active} requests in flight`,
        ),
      user("Alice", alice),
      user("Bob", bob),
    );
}
