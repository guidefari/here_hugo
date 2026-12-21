import { Match } from "effect";
import type { EnrichmentProvider, LabelEnrichment } from "../shared/label-enrichment";
import { Room, number } from "./room";
import "./label-enrichment.css";

const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const Time = Room.fragment((h, at: number) =>
  h.time.attr("datetime", new Date(at).toISOString()).children(date.format(at)),
);
const Provider = Room.fragment(
  (
    h,
    input: {
      name: string;
      scope: string;
      state: EnrichmentProvider;
    },
  ) => {
    const outcome = Match.value(input.state).pipe(
      Match.discriminatorsExhaustive("status")({
        ready: ({ failures }) =>
          failures
            ? `Ready to retry · ${number(failures)} consecutive ${failures === 1 ? "failure" : "failures"}`
            : "Ready for requests",
        cooldown: ({ retryAt, failures }) =>
          h.span.children(
            "Paused until ",
            Time(h, retryAt),
            ` · ${number(failures)} consecutive ${failures === 1 ? "failure" : "failures"}`,
          ),
        unknown: () => "Status unavailable",
      }),
    );
    return h.li
      .attr("data-status", input.state.status)
      .children(
        h.div.children(h.strong.children(input.name), h.span.children(input.scope)),
        h.p.children(outcome),
      );
  },
);

export const LabelEnrichmentStatus = Room.fragment(
  (h, status: LabelEnrichment | null | undefined) => {
    if (!status) {
      return h.p
        .class("labels-status")
        .children("Enrichment status unavailable. Refresh to try again.");
    }
    const counts = [
      { label: "Eligible labels", value: status.eligible },
      { label: "Processed", value: status.processed },
      { label: "Sourced facts", value: status.sourced },
      { label: "No confident match", value: status.noMatch },
      { label: "Awaiting retry", value: status.retrying },
      { label: "Not yet processed", value: status.pending },
    ];
    return h.details.class("label-enrichment").children(
      h.summary.children(
        "Enrichment status ",
        h.span.children(`${number(status.sourced)} of ${number(status.eligible)} labels sourced`),
      ),
      h.div.class("enrichment-body").children(
        h.dl.children(
          ...counts.map(({ label, value }) =>
            h.div.key(label).children(h.dt.children(label), h.dd.children(number(value))),
          ),
        ),
        h.ul.class("enrichment-providers").children(
          Provider(h, {
            name: "MusicBrainz",
            scope: "Shared across endpoints",
            state: status.providers.musicbrainz,
          }),
          Provider(h, {
            name: "Wikidata",
            scope: "SPARQL endpoint",
            state: status.providers.wikidata,
          }),
        ),
        status.nextRetryAt !== null
          ? h.p.children(
              status.nextRetryAt <= status.observedAt ? "Retry due: " : "Next label retry: ",
              Time(h, status.nextRetryAt),
              ". The next scheduled pass resumes eligible work.",
            )
          : null,
        h.p.children(
          "Processed includes deferred checks; retries are not no-matches. Generic and corporate credits are excluded.",
        ),
        h.p.children(
          "Snapshot from ",
          Time(h, status.observedAt),
          ". Refresh the page to update. Ready means requests are not paused.",
        ),
      ),
    );
  },
);
