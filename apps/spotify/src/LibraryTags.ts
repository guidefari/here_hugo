import type { TagState } from "../../../packages/spotify-api/library-tags";
import type { LibraryTagEditor } from "./library-tags-client";
import { Message, Room } from "./room";

export const LibraryTags = Room.fragment(
  (
    h,
    input: {
      readonly state: TagState;
      readonly scope: string;
      readonly owner: boolean;
      readonly editor: typeof LibraryTagEditor.Type | null;
    },
  ) => {
    const { state, scope, owner } = input;
    const editor = owner && input.editor?.target.key === state.key ? input.editor : null;
    const assignment = state.assignment;
    const broadId = `${scope}-broad-tags`;
    const soundsId = `${scope}-sound-tags`;
    const helpId = `${scope}-tag-help`;
    return h.div.class("library-tags").children(
      h.div
        .class("library-tag-list")
        .attr("aria-label", "Music tags")
        .children(
          ...(assignment?.broad ?? []).map((tag) =>
            h.span.class("library-tag broad").key(`broad-${tag}`).children(tag),
          ),
          ...(assignment?.sounds ?? []).map((tag) =>
            h.span.class("library-tag").key(`sound-${tag}`).children(tag),
          ),
          state.overridden ? h.span.class("library-tag-basis").children("Your tags") : null,
          assignment?.inferred
            ? h.span.class("library-tag-basis").children("Estimated style")
            : null,
          assignment?.basis === "artist-associated" && !assignment.inferred
            ? h.span.class("library-tag-basis").children("Artist style")
            : null,
          assignment?.basis === "artist-declared"
            ? h.span.class("library-tag-basis").children("Artist tags")
            : null,
          owner && !editor
            ? h.button
                .attr("type", "button")
                .class("library-tag-edit")
                .on("click", Message.EditLibraryTags({ target: state }))
                .children("Edit tags")
            : null,
        ),
      assignment?.sources.length && owner
        ? h.details.class("library-tag-sources").children(
            h.summary.children(
              assignment.inferred
                ? "Artist identity source; style estimated by Jev"
                : "Tag sources",
            ),
            ...assignment.sources.map((url) =>
              h.a
                .key(url)
                .attr("href", url)
                .attr("target", "_blank")
                .attr("rel", "noreferrer")
                .children(url.split("/")[2] ?? "Source"),
            ),
          )
        : null,
      editor
        ? h.form
            .class("library-tag-editor")
            .attr("aria-label", "Edit music tags")
            .attr("aria-busy", editor.busy ? "true" : "false")
            .on("submit", Message.SaveLibraryTagDraft({ reset: false }))
            .children(
              h.label.attr("for", broadId).children("Broad genres"),
              h.input
                .id(broadId)
                .attr("name", "broad")
                .attr("type", "text")
                .attr("maxlength", "972")
                .attr("aria-describedby", helpId)
                .prop("disabled", editor.busy)
                .value(editor.broad)
                .on("input", ({ value }) =>
                  Message.ChangeLibraryTagDraft({ field: "broad", value }),
                ),
              h.label.attr("for", soundsId).children("Sounds and subgenres"),
              h.input
                .id(soundsId)
                .attr("name", "sounds")
                .attr("type", "text")
                .attr("maxlength", "1944")
                .attr("aria-describedby", helpId)
                .prop("disabled", editor.busy)
                .value(editor.sounds)
                .on("input", ({ value }) =>
                  Message.ChangeLibraryTagDraft({ field: "sounds", value }),
                ),
              h.p
                .id(helpId)
                .class("library-tag-help")
                .children(
                  "Separate tags with commas. Your edits override automatic tags. Leave both fields empty to remove all tags.",
                ),
              h.div.class("library-tag-actions").children(
                h.button
                  .attr("type", "submit")
                  .class("button")
                  .prop("disabled", editor.busy)
                  .children(editor.busy ? "Saving…" : "Save tags"),
                h.button
                  .attr("type", "button")
                  .prop("disabled", editor.busy)
                  .on("click", Message.CloseLibraryTagEditor())
                  .children("Cancel"),
                state.overridden
                  ? h.button
                      .attr("type", "button")
                      .prop("disabled", editor.busy)
                      .on("click", Message.SaveLibraryTagDraft({ reset: true }))
                      .children("Use automatic tags")
                  : null,
              ),
              editor.error
                ? h.p.class("library-tag-error").attr("role", "alert").children(editor.error)
                : null,
            )
        : null,
    );
  },
);

export const TagAttribution = Room.fragment((h) =>
  h.p
    .class("library-tag-attribution")
    .children(
      "Automatic tags use artist/release declarations, ",
      h.a
        .attr("href", "https://www.wikidata.org/wiki/Wikidata:Licensing")
        .attr("target", "_blank")
        .attr("rel", "noreferrer")
        .children("Wikidata (CC0)"),
      " and ",
      h.a
        .attr("href", "https://musicbrainz.org/doc/About/Data_License")
        .attr("target", "_blank")
        .attr("rel", "noreferrer")
        .children("MusicBrainz (CC BY-NC-SA 3.0)"),
      ". Artist-style tags are associations, not audio analysis. Estimated styles are broad Jev guesses, not source-backed genre claims.",
    ),
);
