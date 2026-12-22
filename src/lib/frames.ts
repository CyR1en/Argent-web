/**
 * Runs `draw` once per animation frame while there is something to draw, and not at all otherwise.
 *
 * `draw` answers whether it wants another frame. `trailing` repeats the last one a few times more:
 * WebKit can leave a canvas's final frame queued behind the one before it until another arrives.
 */
export class FrameLoop {
  private raf = 0;
  private previous = 0;
  private owed = 0;
  private stopped = false;

  constructor(
    /** `seconds` is the step since the last frame, held short after a pause; `gap` is it in full, in ms. */
    private draw: (now: number, seconds: number, gap: number) => boolean,
    private trailing = 0
  ) {}

  /** Asks for a frame. Asking again before it comes costs nothing. */
  ask() {
    this.owed = this.trailing;
    this.queue();
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
  }

  private queue() {
    if (!this.raf && !this.stopped) this.raf = requestAnimationFrame(this.run);
  }

  private run = (now: number) => {
    this.raf = 0;
    const gap = this.previous ? now - this.previous : 0;
    this.previous = now;
    if (this.draw(now, gap ? Math.min(0.05, gap / 1000) : 1 / 60, gap)) {
      this.owed = this.trailing;
      this.queue();
    } else if (this.owed > 0) {
      this.owed--;
      this.queue();
    } else {
      this.previous = 0;
    }
  };
}
