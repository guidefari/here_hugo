import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Menu } from "effect/ui/kit";
import { chapters, topics } from "./board";

const items = topics.map(({ id, name, chapter, photos }, index) => ({
  value: id,
  label: name,
  chapter,
  count: photos.length,
  number: String(index + 1).padStart(2, "0"),
}));

class OpenTopic extends Command.Service<OpenTopic>()("E46OpenTopic", {
  args: { id: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ id }) =>
      Effect.sync(() => {
        document.querySelector(".e46")?.dispatchEvent(new CustomEvent("e46-topic", { detail: id }));
      }),
    ),
  );
}

const Message = UiSchema.TaggedEnum({
  Toggled: { open: Schema.Boolean },
  Picked: { id: Schema.String },
});

export const TopicMenu = Html.component({
  name: "E46TopicMenu",
  model: Schema.Struct({ open: Schema.Boolean }),
  message: Message,
})
  .make({
    init: ($) => $.set({ open: false }),
    update: {
      Toggled: ($, { open }) => $.evolve({ open }),
      Picked: ($, { id }) => $.evolve({ open: false }).run(OpenTopic.make({ id })),
    },
    view: (h, model) =>
      Menu(h, {
        props: {
          open: model.open,
          items,
          align: "end",
          sideOffset: 10,
          collisionPadding: 10,
          modal: false,
        },
        onEmit: {
          RequestedOpen: () => Message.Toggled({ open: true }),
          RequestedClose: () => Message.Toggled({ open: false }),
          Picked: ({ value }) => Message.Picked({ id: value }),
          Highlighted: () => undefined,
          RequestedQuery: () => undefined,
          Settled: () => undefined,
        },
        view: (menu) =>
          h.div.class("topic-menu").children(
            menu
              .trigger({ element: h.button })
              .children("All topics", h.span.attr("aria-hidden", "true")),
            menu.mounted
              ? menu.positioner(h.div.class("topic-position")).children(
                  menu.popup(h.div.class("topic-popup")).children(
                    chapters.map((name, chapter) => {
                      const group = String(chapter);
                      const entries = items.filter((item) => item.chapter === chapter);
                      const rows = entries.map(({ value, label, count, number }) =>
                        menu
                          .item({ element: h.div, value })
                          .children(
                            h.small.attr("aria-hidden", "true").children(number),
                            label,
                            h.span.children(count ? String(count) : "Notes"),
                          ),
                      );
                      if (entries.length === 1) {
                        return rows[0];
                      }
                      return menu
                        .group({ element: h.div.key(group), group })
                        .children(
                          menu
                            .groupLabel({ element: h.div.class("topic-label"), group })
                            .children(name),
                          rows,
                        );
                    }),
                  ),
                )
              : [],
          ),
      }),
  })
  .pipe(Component.provide(OpenTopic.layer));
