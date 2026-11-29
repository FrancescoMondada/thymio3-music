// The virtual Thymio on its strip of colours: it only goes straight, so its world has one dimension, x in mm along the strip (0 is where
// the first colour begins), the colour sensor at x and the two ground sensors a little ahead. tests/fake_music_robot.py is its twin.
import { mmPerUnit, FACTORY_15CM_TICKS, GROUND_AHEAD_MM, LEAD_MM, TAIL_MM, STOP_BAR_MM } from '../spec.js';
import { floorColourAt, stripLength, startX } from '../score.js';

// what the ground sensors read over each colour (0..1023): printed colours send the infrared back, black does not
export const GROUND_IR = { r: 700, y: 800, g: 800, c: 500, b: 450, p: 500, w: 950, k: 60, '?': 600 };

export class VirtualThymio {
  constructor({ floor = [], x = startX() } = {}) {
    this.floor = floor;
    this.x = x;
    this.left = 0;
    this.right = 0;
    this.nowMs = 0;
    this.cal = { fw: FACTORY_15CM_TICKS, bw: FACTORY_15CM_TICKS };
    this.k = mmPerUnit(FACTORY_15CM_TICKS);
    this.forced = null;                 // a test or the demonstration robot: the colour under the robot, whatever the floor
  }

  setFloor(stripes) { this.floor = stripes; }
  setSpeed(l, r) { this.left = l; this.right = r; }
  colourAt(x) { return floorColourAt(this.floor, x); }
  colour() { return this.forced ?? this.colourAt(this.x); }
  ground() { return GROUND_IR[this.forced ?? this.colourAt(this.x + GROUND_AHEAD_MM)] ?? GROUND_IR['?']; }

  // The ends of the world: the person cannot drag the robot further than this.
  limits() { return [-LEAD_MM, stripLength(this.floor) + TAIL_MM + STOP_BAR_MM]; }
  place(x) { const [lo, hi] = this.limits(); this.x = Math.max(lo, Math.min(hi, x)); }

  step(ms = 2) {
    this.x += ((this.left + this.right) / 2) * this.k * (ms / 1000);
    this.nowMs += ms;
  }
}
