import { VirtualRobot } from './virtual-robot.js';
import { parseRobotLine, encodeMessage, itemsFor } from '../protocol.js';
import { TICK_MS } from './musician-mode.js';

// The virtual robot as the page sees it: the same events as the real one (see robot/robot-backend-core.js), the same messages to
// choose the instrument and the speed, to start and to stop. The page calls advance() with the real time that has passed; `speed` of
// the simulation says how much robot time a real second is worth. Two events are its own: { type: 'pose', x } (where it is on the
// strip) and what it plays, given to `onSound`.
export class SimBackend {
  constructor(emit, { robot = new VirtualRobot(), speed = 1, onSound = null } = {}) {
    this.emit = emit;
    this.robot = robot;
    this.speed = speed;
    this.onSound = onSound;
    this.acc = 0;
    this.msg = 0;
    this.kind = 'virtual';
  }

  get connected() { return this.robot.running; }
  get x() { return this.robot.body.x; }

  // The mode starts with this instrument and speed.
  start(init = {}) {
    const out = this.robot.start({ speed: init.speed, instrument: init.instrument ?? 0, go: init.go ?? 0 });
    this.take(out);
    this.emit({ type: 'pose', x: this.x });
  }

  stop() {
    if (!this.robot.running) return;
    this.take(this.robot.stop());
    this.emit({ type: 'bye', t: this.robot.clock });
  }

  take({ lines, sounds }) {
    for (const s of sounds) this.onSound?.(s);
    for (const line of lines) {
      const ev = parseRobotLine(line);
      if (ev) this.emit({ ...ev, t: this.robot.clock });
    }
  }

  // The messages to the mode go through the frames, as with the real robot (one frame at each tick).
  apply(change) {
    for (const items of itemsFor(change)) {
      this.msg = (this.msg % 15) + 1;
      this.robot.pushFrames(encodeMessage(items, this.msg));
    }
    return Promise.resolve();
  }

  setFloor(stripes) { this.robot.body.setFloor(stripes); this.place(this.x); }

  // The person moved the robot along the strip (mm).
  place(x) {
    this.robot.body.place(x);
    this.emit({ type: 'pose', x: this.x });
  }

  advance(realMs) {
    if (!this.robot.running) return;
    this.acc = Math.min(this.acc + realMs * this.speed, 2000);
    const before = this.x;
    while (this.acc >= TICK_MS && this.robot.running) {
      this.acc -= TICK_MS;
      const out = this.robot.tick();
      if (out) this.take(out);
      if (this.robot.mode?.quit) { this.stop(); break; }
    }
    if (this.x !== before) this.emit({ type: 'pose', x: this.x });
  }
}
