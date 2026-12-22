import type { LibraryItem } from "../../../packages/spotify-api/saved-library";
import { Captions } from "./ListeningParts";
import { LogRow } from "./LogRow";
import { ShowMore } from "./Notice";
import { Room } from "./room";
import type { Message } from "./room";
import { savedSongRow } from "./saved-row";
import { Section } from "./PageSection";

type Input = {
  readonly items: ReadonlyArray<typeof LibraryItem.Type>;
  readonly note: string;
  readonly scope: string;
  readonly commaNames: ReadonlyArray<string>;
  readonly more: typeof Message.Type | null;
  readonly loading: boolean;
};

export const SavedSongs = Room.fragment(
  (h, { items, note, scope, commaNames, more, loading }: Input) =>
    items.length || more
      ? Section(h, { title: "Saved songs", holds: "saved", note }, [
          Captions(h, ["Title and artist", "Saved"]),
          h.ol
            .class("log-list")
            .children(
              ...items.map((item, index) =>
                LogRow(h, savedSongRow({ item, index, scope, commaNames })),
              ),
            ),
          more ? ShowMore(h, { label: "Load more saved songs", loading, send: more }) : null,
        ])
      : null,
);
