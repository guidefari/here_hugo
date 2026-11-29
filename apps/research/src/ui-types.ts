import type { View } from "@effect/ui";
import type { Html as EffectHtml } from "@effect/ui/html";
import type { Message } from "./app";

export type HtmlBuilder<M> = EffectHtml.H<M>;
export type Html = View.Content<Message>;
export type Document = { readonly title: string; readonly body: Html };
