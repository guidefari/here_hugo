import { Schema } from "effect";
import { Mount } from "effect/ui";
import { Html } from "effect/ui/html";
import { controlsView } from "./controls-view";
import { wrap } from "./engine";
import { panelView } from "./panel-view";
import { engineSelection } from "./parts";
import { EngineStage } from "./stage/mount";
import { StageReport } from "./stage/settings";
import { StudyEvents, StudyMessage, StudyModel } from "./study-model";

export const EngineStudy = Html.component({
  name: "EngineStudy",
  props: Schema.Struct({ path: Schema.String }),
  model: StudyModel,
  message: StudyMessage,
  events: StudyEvents,
}).make({
  init: () => ({
    stage: "Loading",
    variant: "B22",
    crank: 40,
    playing: false,
    rpm: 6,
    explode: 0,
    cutaway: true,
  }),
  update: {
    ReportedStage: ($, { report }) =>
      StageReport.match(report, {
        Ready: ({ reducedMotion }) => $.evolve({ stage: "Ready", playing: !reducedMotion }),
        Turned: ({ crank }) => $.evolve($.model.playing ? { crank } : {}),
        Picked: ({ part }) => $.emit(StudyEvents.ChosePart({ part })),
        Unavailable: () => $.evolve({ stage: "Unavailable", playing: false }),
      }),
    ChangedCrank: ($, { crank }) => $.evolve({ crank: wrap(crank), playing: false }),
    ChangedExplode: ($, { explode }) => $.evolve({ explode: Math.min(1, Math.max(0, explode)) }),
    ClickedPlay: ($) => $.evolve({ playing: !$.model.playing }),
    ClickedSpeed: ($, { rpm }) => $.evolve({ rpm, playing: true }),
    ClickedCutaway: ($) => $.evolve({ cutaway: !$.model.cutaway }),
    ClickedVariant: ($, { variant }) => $.evolve({ variant }),
  },
  view: (h, model) => {
    const selection = engineSelection(h.props.path);
    const { variant, crank, playing, rpm, explode, cutaway } = model;
    return h.div.class("m54-study").children(
      h.section
        .class("m54-stage")
        .attr("aria-label", "Interactive engine model")
        .children(
          h.div.class("m54-canvas").onMount(
            EngineStage({
              part: selection._tag === "Part" ? selection.part.id : null,
              variant,
              crank,
              playing,
              rpm,
              explode,
              cutaway,
            }).pipe(Mount.map((report) => StudyMessage.ReportedStage({ report }))),
          ),
          model.stage === "Ready"
            ? null
            : h.p
                .class("m54-stage-status")
                .attr("role", "status")
                .children(
                  model.stage === "Loading"
                    ? "Building the engine…"
                    : "The 3D model needs WebGL, which this browser could not start. The notes and parts lists still work.",
                ),
          controlsView(model, h),
        ),
      h.div.class("m54-panel").children(panelView(selection, model.variant, h)),
    );
  },
});
