import { Schema } from "effect";
import { CreditSource, LabelFacts, labelKey } from "../shared/labels";
import { commonsThumbnail } from "../shared/commons-image";
import type { LabelCandidate } from "./label-facts";

const value = Schema.Struct({ value: Schema.String });
const literal = (text: string) => `${JSON.stringify(text.normalize("NFC").trim())}@en`;
const one = (values: ReadonlyArray<string | undefined>) => {
  const unique = new Set(values.filter((item) => item !== undefined));
  return unique.size === 1 ? ([...unique][0] ?? null) : null;
};
export const WikidataLabels = Schema.Struct({
  results: Schema.Struct({
    bindings: Schema.Array(
      Schema.Struct({
        label: Schema.Struct({
          value: Schema.String.check(
            Schema.isPattern(/^https?:\/\/www\.wikidata\.org\/entity\/Q[1-9]\d*$/),
          ),
        }),
        matchedName: value,
        artistName: value,
        labelLabel: value,
        countryLabel: Schema.optionalKey(value),
        begin: Schema.optionalKey(value),
        end: Schema.optionalKey(value),
        website: Schema.optionalKey(value),
        logo: Schema.optionalKey(value),
      }),
    ),
  }),
});

export function wikidataQuery({ name, artists }: LabelCandidate) {
  const query = `
SELECT DISTINCT ?label ?matchedName ?artistName ?labelLabel ?countryLabel ?begin ?end ?website ?logo WHERE {
  {
    SELECT ?label (SAMPLE(?matched) AS ?matchedName) (SAMPLE(?artistMatch) AS ?artistName) WHERE {
      VALUES ?matched { ${literal(name)} }
      VALUES ?artistMatch { ${artists.slice(0, 2).map(literal).join(" ")} }
      ?label (rdfs:label|skos:altLabel) ?matched;
             wdt:P31/wdt:P279* wd:Q18127.
      ?artist (rdfs:label|skos:altLabel) ?artistMatch.
      { ?artist wdt:P264 ?label. }
      UNION { ?release wdt:P175 ?artist; wdt:P264 ?label. }
    } GROUP BY ?label LIMIT 2
  }
  OPTIONAL { ?label wdt:P17 ?country. }
  OPTIONAL { ?label wdt:P571 ?begin. }
  OPTIONAL { ?label wdt:P576 ?end. }
  OPTIONAL { ?label wdt:P856 ?website. }
  OPTIONAL { ?label wdt:P154 ?logo. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} LIMIT 100`;
  const url = new URL("https://query.wikidata.org/sparql");
  url.searchParams.set("query", query);
  url.searchParams.set("format", "json");
  return url.href;
}

export function wikidataFacts(
  data: typeof WikidataLabels.Type,
  candidate: LabelCandidate,
): LabelFacts | null {
  const rows = data.results.bindings;
  if (!rows.length || rows.length >= 100) {
    return null;
  }
  const ids = new Set(rows.map((row) => row.label.value.split("/").at(-1)));
  if (
    ids.size !== 1 ||
    rows.some(
      (row) =>
        labelKey(row.matchedName.value) !== labelKey(candidate.name) ||
        !candidate.artists.some((artist) => labelKey(artist) === labelKey(row.artistName.value)),
    )
  ) {
    return null;
  }
  const [row] = rows;
  if (!row) {
    return null;
  }
  const links = [
    ...new Set(rows.flatMap((item) => (item.website ? [item.website.value] : []))),
  ].flatMap((url) => (Schema.is(CreditSource)(url) ? [{ kind: "Website", url }] : []));
  const parsed = Schema.decodeUnknownOption(LabelFacts)({
    name: row.labelLabel.value,
    type: "Record label",
    area: one(rows.map((item) => item.countryLabel?.value)),
    begin: one(rows.map((item) => item.begin?.value.slice(0, 10))),
    end: one(rows.map((item) => item.end?.value.slice(0, 10))),
    links,
    source: `https://www.wikidata.org/entity/${[...ids][0]}`,
    image: rows.map((item) => item.logo && commonsThumbnail(item.logo.value)).find(Boolean) ?? null,
  });
  return parsed._tag === "Some" ? parsed.value : null;
}
