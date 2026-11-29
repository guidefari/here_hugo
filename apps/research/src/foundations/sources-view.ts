import { Html } from "@effect/ui/html";
import type { HtmlBuilder } from "../ui-types";
import type { Message } from "../app";
import { strands } from "./curriculum";

export const sourcesId = "foundations-sources";
const external = (href: string, label: string, h: HtmlBuilder<Message>) =>
  h.a.attr("href", href).attr("rel", "noopener noreferrer").children(label);
const breadthAreas = "Artificial Intelligence; Graphics and Interactive Techniques; Human-Computer Interaction; Specialized Platform Development; Society, Ethics, and the Profession";

export function sourcesView(h: HtmlBuilder<Message>) {
  return h.section.attr("id", sourcesId).ref(Html.ref(sourcesId, "section")).class("fm-sources")
    .attr("aria-labelledby", "fm-sources-title").attr("tabindex", "-1").children(
      h.h2.attr("id", "fm-sources-title").children("Sources and scope"),
      h.p.children("Researched on 26 November 2026. The grouping, study passes, experiments, project routes, and revisiting method are a study design, not an official ACM syllabus, a prescribed degree sequence, or a reconstruction of any earlier course."),
      h.div.class("fm-sources-grid").children(
        h.div.children(
          h.h3.children("Coverage reference: CS2023"),
          h.p.children(
            "The joint ACM/IEEE-CS/AAAI ",
            external("https://csed.acm.org/knowledge-areas/", "CS2023 knowledge-area index", h),
            " and ", external("https://csed.acm.org/final-report/", "final report", h),
            " supply the coverage check. Its 17 knowledge areas are not 17 compulsory courses in a fixed order; the report distinguishes shared CS Core from deeper study.",
          ),
          h.div.class("fm-table-scroll").attr("tabindex", "0").attr("aria-labelledby", "fm-areas-caption").children(
            h.table.class("fm-table").children(
              h.caption.attr("id", "fm-areas-caption").children("Proposed strands and related CS2023 knowledge areas"),
              h.thead.children(h.tr.children(
                h.th.attr("scope", "col").children("Proposed strand"),
                h.th.attr("scope", "col").children("Related knowledge areas"),
              )),
              h.tbody.children(
                strands.map((strand) => h.tr.key(strand.id).children(
                  h.th.attr("scope", "row").children(strand.title),
                  h.td.children(strand.knowledgeAreas.join("; ")),
                )),
                h.tr.key("breadth").children(
                  h.th.attr("scope", "row").children("Deliberate breadth and recurring human concerns"),
                  h.td.children(breadthAreas),
                ),
              ),
            ),
          ),
          h.p.class("fm-quiet").children("Performance and reliability are explicit modules because of the systems engineering goal. That is a study-design choice, not a claim that CS2023 names them as separate knowledge areas."),
        ),
        h.div.children(
          h.h3.children("Structural comparison: MIT"),
          h.p.children(
            "MIT's ",
            external("https://catalog.mit.edu/degree-charts/computer-science-engineering-course-6-3/", "2026/27 Computer Science and Engineering degree chart", h),
            " combines programming and software construction, mathematics for CS, algorithms, theory alternatives, systems alternatives, low-level C and assembly, computation structures, and further mathematics and track electives. It supports a mathematical and theoretical backbone, not just an operations syllabus. Its alternatives remain alternatives.",
          ),
          h.p.children(
            "One possible later resource is ",
            external("https://pdos.csail.mit.edu/6.1810/2025/overview.html", "MIT's Fall 2025 Operating System Engineering", h),
            ", which teaches through extending the xv6 operating system. It is a dated course resource, not a claim of enrolment or access to MIT assessment.",
          ),
        ),
      ),
    );
}
