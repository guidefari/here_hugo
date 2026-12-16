import { boardFrameGap, observeBoard } from "@here/telemetry/board";

type Motion = "pan" | "zoom" | "move";

export function observeMotion(signal: AbortSignal) {
  let action: Motion | undefined;
  let finish: ReturnType<typeof observeBoard> | undefined;
  let lastInput = 0;
  let previous = 0;
  let longest = 0;
  let frame = 0;

  const end = () => {
    cancelAnimationFrame(frame);
    if (longest && !document.hidden) {
      boardFrameGap(longest);
    }
    finish?.(signal.aborted ? "cancelled" : "success");
    action = undefined;
    previous = 0;
    longest = 0;
  };
  const tick = (now: number) => {
    if (previous) {
      longest = Math.max(longest, now - previous);
    }
    previous = now;
    if (now - lastInput > 150) {
      end();
    } else {
      frame = requestAnimationFrame(tick);
    }
  };
  signal.addEventListener("abort", end, { once: true });
  document.addEventListener("visibilitychange", end, { signal });
  return (next: Motion) => {
    lastInput = performance.now();
    if (action === next) {
      return;
    }
    if (action) {
      end();
    }
    action = next;
    finish = observeBoard(action);
    frame = requestAnimationFrame(tick);
  };
}
