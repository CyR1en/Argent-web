/** One value on a damped spring, stepped by whoever owns the frame. */
export class Spring {
  velocity = 0;
  target: number;

  constructor(
    public value: number,
    /** How quickly it answers, in radians per second. */
    private frequency = 12,
    /** 1 settles without passing its target; a little under lets it lean past. */
    private damping = 1
  ) {
    this.target = value;
  }

  jump(value: number) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }

  step(seconds: number) {
    // Short sub-steps keep a stiff spring stable through a dropped frame.
    const steps = Math.max(1, Math.ceil(seconds / 0.008));
    const dt = seconds / steps;
    for (let i = 0; i < steps; i++) {
      const pull = this.frequency * this.frequency * (this.target - this.value);
      this.velocity += (pull - 2 * this.damping * this.frequency * this.velocity) * dt;
      this.value += this.velocity * dt;
    }
  }

  settled(within = 0.05): boolean {
    return Math.abs(this.target - this.value) < within && Math.abs(this.velocity) < within * 10;
  }
}
