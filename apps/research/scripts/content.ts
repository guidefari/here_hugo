import { createMarkdownProcessor, parseFrontmatter } from "@astrojs/markdown-remark";
import { Schema } from "effect";
import { compileChapters } from "./chapters";

const Frontmatter = Schema.Struct({
  title: Schema.String.check(Schema.isMinLength(1)),
  description: Schema.String.check(Schema.isMinLength(1)),
  date: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/)),
  updated: Schema.optional(Schema.String),
  tags: Schema.optional(Schema.Array(Schema.String)),
  parent: Schema.optional(Schema.String),
  draft: Schema.optional(Schema.Boolean),
});

export async function compileReports(files: ReadonlyArray<{ id: string; text: string }>) {
  const markdown = await createMarkdownProcessor({
    shikiConfig: { themes: { light: "github-light", dark: "github-dark" } },
  });
  const reports = await Promise.all(
    files.map(async (file) => {
      const parsed = parseFrontmatter(file.text);
      const data = Schema.decodeUnknownSync(Frontmatter)({
        ...parsed.frontmatter,
        date:
          parsed.frontmatter.date instanceof Date
            ? parsed.frontmatter.date.toISOString().slice(0, 10)
            : parsed.frontmatter.date,
      });
      if (data.draft === true) return [];
      const rendered = await markdown.render(parsed.content);
      const html = wrapTables(linkCitations(rendered.code));
      return [
        {
          ...data,
          id: file.id,
          tags: data.tags ?? [],
          html,
          headings: rendered.metadata.headings,
          chapters: compileChapters(html, rendered.metadata.headings),
        },
      ];
    }),
  );
  const published = reports.flat().sort((a, b) => b.date.localeCompare(a.date));
  const ids = new Set(published.map((report) => report.id));
  published.forEach((report) => {
    if (report.parent && !ids.has(report.parent))
      throw new Error(`Missing published parent: ${report.id}`);
  });
  return published;
}

function wrapTables(html: string) {
  return html
    .replaceAll(
      "<table>",
      '<div class="table-scroll" tabindex="0" role="group" aria-label="Table, scrolls sideways"><table>',
    )
    .replaceAll("</table>", "</table></div>");
}

function linkCitations(html: string) {
  const sourcesHeading = html.match(/<h2\b[^>]*\bid="sources[^"]*"[^>]*>/);
  if (!sourcesHeading || sourcesHeading.index === undefined) {
    return html;
  }
  const headingStart = sourcesHeading.index;
  const afterHeading = html.slice(headingStart);
  const olMatch = afterHeading.match(/<ol\b[^>]*>[\s\S]*?<\/ol>/);
  if (!olMatch || olMatch.index === undefined) {
    return html;
  }

  let count = 0;
  const numberedOl = olMatch[0].replaceAll(/<li(\b[^>]*)>/g, (tag, attrs: string) => {
    count += 1;
    if (/\bid=/.test(attrs)) {
      return tag;
    }
    return `<li id="source-${count}"${attrs}>`;
  });
  if (count === 0) {
    return html;
  }

  const olStart = headingStart + olMatch.index;
  const olEnd = olStart + olMatch[0].length;
  const beforeOl = replaceTextCitations(html.slice(0, olStart), count);
  return `${beforeOl}${numberedOl}${html.slice(olEnd)}`;
}

function replaceTextCitations(html: string, maxSource: number) {
  let codeDepth = 0;
  let preDepth = 0;
  let linkDepth = 0;
  return html.replaceAll(/<[^>]+>|\[(\d+)\]/g, (token, digits: string | undefined) => {
    if (digits === undefined) {
      const lower = token.toLowerCase();
      if (/^<code\b/.test(lower)) {
        codeDepth += 1;
      } else if (/^<\/code>/.test(lower)) {
        codeDepth = Math.max(0, codeDepth - 1);
      } else if (/^<pre\b/.test(lower)) {
        preDepth += 1;
      } else if (/^<\/pre>/.test(lower)) {
        preDepth = Math.max(0, preDepth - 1);
      } else if (/^<a\b/.test(lower)) {
        linkDepth += 1;
      } else if (/^<\/a>/.test(lower)) {
        linkDepth = Math.max(0, linkDepth - 1);
      }
      return token;
    }
    if (codeDepth > 0 || preDepth > 0 || linkDepth > 0) {
      return token;
    }
    const index = Number(digits);
    if (index < 1 || index > maxSource) {
      return token;
    }
    return `<sup class="cite"><a href="#source-${index}" aria-label="Source ${index}">[${index}]</a></sup>`;
  });
}
