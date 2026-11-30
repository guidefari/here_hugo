import type { Report } from "../report";
import { formatDate } from "../report";
import { rooms } from "../rooms";

export type IndexEntry = {
  readonly kind: "Room" | "Report" | "Note";
  readonly title: string;
  readonly detail: string;
  readonly href: string;
  readonly reload: boolean;
};

type Candidate = { readonly entry: IndexEntry; readonly text: string };

export function indexEntries(reports: ReadonlyArray<Report>, query: string): ReadonlyArray<IndexEntry> {
  const needle = query.trim().toLowerCase();
  if (needle === "") return [];
  const terms = needle.split(/\s+/);
  const rank = ({ entry }: Candidate) => {
    const title = entry.title.toLowerCase();
    if (title.startsWith(needle)) return 0;
    if (title.includes(needle)) return 1;
    return entry.kind === "Note" ? 3 : 2;
  };
  return candidates(reports)
    .filter(({ text }) => terms.every((term) => text.includes(term)))
    .map((candidate, order) => ({ candidate, order }))
    .sort((a, b) => rank(a.candidate) - rank(b.candidate) || a.order - b.order)
    .map(({ candidate }) => candidate.entry);
}

function candidates(reports: ReadonlyArray<Report>): ReadonlyArray<Candidate> {
  const roomCandidates = rooms.map((room): Candidate => ({
    entry: { kind: "Room", title: room.name, detail: room.blurb, href: room.href, reload: room.reload },
    text: `${room.name} ${room.title} ${room.kicker} ${room.blurb}`.toLowerCase(),
  }));
  const reportCandidates = reports.map((report): Candidate => {
    const parent = reports.find((entry) => entry.id === report.parent);
    return {
      entry: {
        kind: report.parent ? "Note" : "Report",
        title: report.title,
        detail: parent ? `Source note in ${parent.title}` : `${formatDate(report.date)} · ${report.description}`,
        href: `/reports/${report.id}/`,
        reload: false,
      },
      text: `${report.title} ${report.description} ${report.tags.join(" ")}`.toLowerCase(),
    };
  });
  return [...roomCandidates, ...reportCandidates];
}
