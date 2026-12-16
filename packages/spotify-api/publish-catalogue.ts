import type { publicProjection } from "./catalogue-admin";

export async function publishCatalogue(value: ReturnType<typeof publicProjection>) {
  const process = Bun.spawn(
    [
      "ssh",
      "-T",
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=5",
      "guidefari@nixos-desktop.tail2afaf7.ts.net",
      "cd /home/guidefari/source/oss/here_hugo && bun scripts/spotify/publish-catalogue.ts",
    ],
    { stdin: "pipe", stdout: "pipe", stderr: "ignore", timeout: 30_000 },
  );
  await process.stdin.write(JSON.stringify(value));
  await process.stdin.end();
  await new Response(process.stdout).text();
  if ((await process.exited) !== 0) {
    throw new Error("Public catalogue publishing unavailable");
  }
}
