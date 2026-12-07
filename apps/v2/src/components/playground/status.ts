export type RunStatusValue =
  | "idle"
  | "booting"
  | "installing"
  | "running"
  | "finished"
  | "failed"
  | "unsupported";

export const RunStatus = {
  idle: "idle",
  booting: "booting",
  installing: "installing",
  running: "running",
  finished: "finished",
  failed: "failed",
  unsupported: "unsupported",
} as const satisfies { readonly [Status in RunStatusValue]: Status };

const labels: Record<RunStatusValue, string> = {
  idle: "Ready to run",
  booting: "Starting Node",
  installing: "Installing packages",
  running: "Running",
  finished: "Exited cleanly",
  failed: "Exited with an error",
  unsupported: "Can't run in this browser",
};

export function statusLabel(status: RunStatusValue): string {
  return labels[status];
}

export function isBusy(status: RunStatusValue): boolean {
  return (
    status === RunStatus.booting || status === RunStatus.installing || status === RunStatus.running
  );
}
