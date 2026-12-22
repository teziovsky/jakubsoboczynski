/**
 * Calls back with the target the visitor is reading: the last one whose top has passed a line across the
 * window, at `line` of its height (0.5 is the middle). Before any has passed it, the first one counts; at the
 * end of the page the last one does, even when it is too short to reach the line. Calls back once at the
 * start and then on every change. Returns a function that stops it.
 */
export function createScrollSpy(targets: HTMLElement[], cb: (el: HTMLElement) => void, line = 0.5): () => void {
  let current: HTMLElement | undefined;
  let frame = 0;

  function update() {
    frame = 0;
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
    let found = targets[0];
    for (const target of targets) {
      if (target.getBoundingClientRect().top < innerHeight * line) found = target;
    }
    if (atEnd) found = targets.at(-1);
    if (!found || found === current) return;
    current = found;
    cb(found);
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule);
  update();

  return () => {
    removeEventListener("scroll", schedule);
    removeEventListener("resize", schedule);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };
}
