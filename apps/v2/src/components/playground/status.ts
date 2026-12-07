export type RunStatusValue =
  | "idle"
  | "booting"
  | "installing"
  | "running"
  | "finished"
  | "failed"
  | "unsupported";

export const RunStatus: { readonly [Status in RunStatusValue]: Status } = {
  idle: "idle",
  booting: "booting",
  installing: "installing",
  running: "running",
  finished: "finished",
  failed: "failed",
  unsupported: "unsupported",
};

const labels: Record<RunStatusValue, string> = {
  idle: "Ready",
  booting: "Booting Node in your browser",
  installing: "Installing dependencies",
  running: "Running npm start",
  finished: "Finished",
  failed: "Failed",
  unsupported: "Can't run here",
};

export function statusLabel(status: RunStatusValue): string {
  return labels[status];
}

export function isBusy(status: RunStatusValue): boolean {
  return (
    status === RunStatus.booting || status === RunStatus.installing || status === RunStatus.running
  );
}
