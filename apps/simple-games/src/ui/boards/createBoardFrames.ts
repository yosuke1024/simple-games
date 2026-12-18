/**
 * A single pending paint per board. The board returns true only while it
 * has work for the next frame. Inputs can call start many times between
 * paints, and a new burst always starts with zero elapsed time.
 */
export function createBoardFrames(maxStepMs: number, paint: (dt: number) => boolean) {
  let pending: number | null = null;
  let lastTime: number | null = null;

  function start() {
    if (pending === null && !document.hidden) pending = requestAnimationFrame(frame);
  }

  function frame(now: number) {
    pending = null;
    if (document.hidden) {
      lastTime = null;
      return;
    }
    const dt = lastTime === null ? 0 : Math.max(0, Math.min(now - lastTime, maxStepMs));
    if (paint(dt)) {
      lastTime = now;
      start();
    } else {
      lastTime = null;
    }
  }

  function stop() {
    if (pending !== null) cancelAnimationFrame(pending);
    pending = null;
    lastTime = null;
  }

  return { start, stop, frame };
}
