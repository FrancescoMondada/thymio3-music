// The virtual Thymio: the physics (sim/physics.js) with the JavaScript twin of the mode in it (sim/musician-mode.js).
// One tick() is 20 ms of the robot's life: the mode decides, then the physics moves the body in ten steps of 2 ms.
import { VirtualThymio } from './physics.js';
import { MusicianMode, TICK_MS } from './musician-mode.js';

const STEPS_PER_TICK = TICK_MS / 2;

export class VirtualRobot {
  constructor(options = {}) {
    this.body = new VirtualThymio(options);
    this.mode = null;
    this.queue = [];                  // frames that the page wrote, one is read at each tick
    this.buttons = [0, 0, 0, 0, 0];
    this.lines = [];                  // what the mode said, since the last take()
    this.sounds = [];                 // what it played: ['tone', freq] | ['onboard', id] | ['stop']
    this.busy = 0;                    // a test: this many sounds refuse to start
  }

  get running() { return !!this.mode; }
  get clock() { return this.body.nowMs; }

  // Start the mode: returns what it says at once. `init`: { speed, instrument, go }.
  start(init = {}) {
    this.body.setSpeed(0, 0);
    this.queue = [];
    const refuse = () => { if (this.busy > 0) { this.busy -= 1; throw new Error('busy'); } };
    this.mode = new MusicianMode(this.body, {
      speed: init.speed,
      instrument: init.instrument ?? 0,
      go: init.go ?? 0,
      say: (text) => this.lines.push(text),
      snd: {
        stop: () => this.sounds.push(['stop']),
        playTone: (freq) => { refuse(); this.sounds.push(['tone', freq]); },
        playOnboard: (id) => { refuse(); this.sounds.push(['onboard', id]); },
      },
    });
    this.mode.start();
    return this.take();
  }

  stop() {
    if (this.mode) this.mode.stop();
    this.mode = null;
    this.queue = [];
    return this.take();
  }

  pushFrames(frames) { this.queue.push(...frames); }

  // The Bluetooth command of the page also sets the wheels, to the speeds in it; the mode sets them again at its next tick.
  poke(left, right) { this.body.setSpeed(left, right); }

  take() {
    const out = { lines: this.lines, sounds: this.sounds };
    this.lines = [];
    this.sounds = [];
    return out;
  }

  tick() {
    let out = null;
    if (this.mode) {
      const frame = this.queue.length ? this.queue.shift() : null;
      this.mode.tick({ buttons: this.buttons, frame });
      out = this.take();
    }
    for (let i = 0; i < STEPS_PER_TICK; i++) this.body.step();
    return out;
  }
}
