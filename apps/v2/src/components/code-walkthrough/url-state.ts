export const STEP_PARAM = "step";
export const STEP_EVENT = "code-walkthrough:step";

export function clampStep(index: number, total: number) {
  return Math.max(0, Math.min(Number.isInteger(index) ? index : 0, total - 1));
}

export function readStep(href: string, total: number) {
  const raw = new URL(href).searchParams.get(STEP_PARAM);
  if (raw === null || !/^\d+$/.test(raw)) {
    return 0;
  }
  return clampStep(Number(raw) - 1, total);
}

export function withStep(href: string, index: number) {
  const url = new URL(href);
  if (index === 0) {
    url.searchParams.delete(STEP_PARAM);
  } else {
    url.searchParams.set(STEP_PARAM, `${index + 1}`);
  }
  return url.href;
}
