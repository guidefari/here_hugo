import { runPerformanceCommand } from "../performance/command";

await runPerformanceCommand(Bun.argv.slice(2));
