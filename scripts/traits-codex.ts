import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";
import { Effect, Layer, Stream } from "effect";
import { AiError, LanguageModel, OpenAiStructuredOutput } from "effect/ai";

const exec = promisify(execFile);
const failure = (description: string) =>
  AiError.make({
    module: "TraitsCodex",
    method: "generateObject",
    reason: new AiError.UnknownError({ description }),
  });

async function generate(options: LanguageModel.ProviderOptions, signal: AbortSignal) {
  if (options.responseFormat.type !== "json") {
    throw new Error("Expected structured output");
  }
  const { jsonSchema } = OpenAiStructuredOutput.toCodecOpenAI(options.responseFormat.schema);
  const cwd = await mkdtemp(join(tmpdir(), "traits-codex-"));
  try {
    await writeFile(join(cwd, "schema.json"), JSON.stringify(jsonSchema));
    const run = exec(
      "codex",
      [
        "exec",
        "--ignore-user-config",
        "--ephemeral",
        "--skip-git-repo-check",
        "--sandbox",
        "read-only",
        "--disable",
        "shell_tool",
        "--disable",
        "unified_exec",
        "--disable",
        "apps",
        "--disable",
        "multi_agent",
        "-c",
        'web_search="disabled"',
        "-c",
        'model_reasoning_effort="low"',
        "--model",
        "gpt-6.1-sol",
        "--output-schema",
        "schema.json",
        "--output-last-message",
        "result.json",
        "-",
      ],
      {
        cwd,
        signal,
        timeout: 90_000,
        env: {
          HOME: homedir(),
          CODEX_HOME: process.env.CODEX_HOME,
          PATH: [process.env.PATH, join(homedir(), ".local/bin")].join(delimiter),
        },
      },
    );
    run.child.stdin?.end(
      `Return only the JSON requested by these messages. Use no tools.\n${JSON.stringify(options.prompt.content)}`,
    );
    await run;
    return (await readFile(join(cwd, "result.json"), "utf8")).trim();
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

export const codexLanguageModel = Layer.effect(
  LanguageModel.LanguageModel,
  LanguageModel.make({
    codecTransformer: OpenAiStructuredOutput.toCodecOpenAI,
    generateText: (options) =>
      Effect.tryPromise({
        try: (signal) => generate(options, signal),
        catch: () =>
          failure("Codex generation failed. Check codex login status and GPT-6.1 Sol access."),
      }).pipe(Effect.map((text) => [{ type: "text", text }])),
    streamText: () => Stream.fail(failure("Traits only supports structured output.")),
  }),
);
