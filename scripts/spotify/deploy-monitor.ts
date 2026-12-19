import { Schema } from "effect";

const operation = process.argv[2];
if (operation !== "plan" && operation !== "deploy") {
  throw new Error("Choose plan or deploy");
}
const zones = await fetch("https://api.cloudflare.com/client/v4/zones?name=guidefari.com", {
  headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` },
});
const {
  result: [zone],
} = Schema.decodeUnknownSync(
  Schema.Struct({
    success: Schema.Literal(true),
    result: Schema.Tuple([
      Schema.Struct({ id: Schema.NonEmptyString, name: Schema.Literal("guidefari.com") }),
    ]),
  }),
)(await zones.json());
const routing = await fetch(
  `https://api.cloudflare.com/client/v4/zones/${zone.id}/email/routing/rules/catch_all`,
  {
    headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` },
  },
);
const recipient = Schema.decodeUnknownOption(
  Schema.Struct({
    success: Schema.Literal(true),
    result: Schema.Struct({
      enabled: Schema.Literal(true),
      actions: Schema.Tuple([
        Schema.Struct({
          type: Schema.Literal("forward"),
          value: Schema.Tuple([
            Schema.String.check(Schema.isPattern(/^[a-z0-9._+-]+@icloud\.com$/i)),
          ]),
        }),
      ]),
    }),
  }),
)(await routing.json());
if (recipient._tag === "None") {
  throw new Error("Expected one active iCloud forwarding destination");
}
const address = recipient.value.result.actions[0].value[0];
const args = [
  "bun",
  "alchemy",
  operation,
  "infra/music-monitor.run.ts",
  "--stage",
  "prod",
  "--no-input",
];
if (operation === "deploy") {
  args.push("--yes");
}
const result = Bun.spawnSync(args, { env: { ...process.env, MUSIC_ALERT_RECIPIENT: address } });
const output = [result.stdout, result.stderr]
  .map((b) => b.toString().replaceAll(address, "[private recipient]"))
  .join("\n");
process.stdout.write(output);
process.exit(result.exitCode);
