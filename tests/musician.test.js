// The JavaScript twin of the mode (src/sim/musician-mode.js) against the Python mode: tests/golden-music.json holds the inputs of a few
// scenarios and what src/py/musician_mode.py did with them on a virtual robot
// (python3 -I tests/test_musician_mode.py --golden tests/golden-music.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VirtualThymio } from '../src/sim/physics.js';
import { MusicianMode } from '../src/sim/musician-mode.js';
import { VirtualRobot } from '../src/sim/virtual-robot.js';
import { encodeMessage, speedItem, commandItem, CMD } from '../src/protocol.js';

const golden = JSON.parse(readFileSync(new URL('./golden-music.json', import.meta.url), 'utf8'));

// The harness of tests/test_musician_mode.py, tick by tick: the inputs of tick t are set, the mode runs, the physics moves 10 steps.
function replay(sc) {
  const body = new VirtualThymio({ floor: sc.floor.map(([c, mm]) => ({ c, mm })) });
  const lines = [];
  const sounds = [];
  let busy = 0;
  const start = (...what) => {
    if (busy > 0) { busy -= 1; throw new Error('busy'); }
    sounds.push([body.nowMs, ...what]);
  };
  const buttons = new Map(sc.buttons);
  const frames = new Map(sc.frames);
  const colours = new Map(sc.colours);
  const refuse = new Map(sc.busy);
  const inputs = (t) => {
    if (colours.has(t)) body.forced = colours.get(t);
    if (refuse.has(t)) busy = refuse.get(t);
  };
  inputs(0);
  const mode = new MusicianMode(body, {
    speed: sc.speed, instrument: sc.instrument, go: sc.go, say: (text) => lines.push([body.nowMs, text]),
    snd: { stop: () => sounds.push([body.nowMs, 'stop']), playTone: (f) => start('tone', f), playOnboard: (i) => start('onboard', i) },
  });
  mode.start();
  for (let t = 0; t < sc.ticks; t++) {
    if (t) inputs(t);
    const b = [0, 0, 0, 0, 0];
    if (buttons.has(t)) b[buttons.get(t)] = 1;
    mode.tick({ buttons: b, frame: frames.get(t) || null });
    for (let i = 0; i < 10; i++) body.step();          // (the loop of run() sleeps out its tick before it looks at quit)
    if (mode.quit) break;
  }
  mode.stop();                                          // cleanup(), whatever ended the mode
  return { lines: lines.filter(([, l]) => l !== '@@bye'), sounds, body };
}

for (const sc of golden.scenarios) {
  test(`the JavaScript mode does what the Python mode did: ${sc.name}`, () => {
    const out = replay(sc);
    const n = Math.min(sc.lines.length, out.lines.length);
    for (let i = 0; i < n; i++) assert.deepEqual(out.lines[i], sc.lines[i], `line ${i}`);
    assert.equal(out.lines.length, sc.lines.length, 'same number of lines');
    assert.deepEqual(out.sounds, sc.sounds, 'same sounds');
    assert.ok(Math.abs(out.body.x - sc.x) < 1e-3, `x ${out.body.x} vs ${sc.x}`);
  });
}

test('the frames of a message are the same as the ones the Python test encodes', () => {
  for (const g of golden.frames) assert.deepEqual(encodeMessage(g.items, g.msg), g.frames);
});

test('the scenarios exercise what they are for', () => {
  const words = new Set();
  for (const sc of golden.scenarios) for (const [, l] of sc.lines) words.add(l.split(' ')[0]);
  for (const w of ['@@n', '@@p', '@@instr', '@@speed', '@@state', '@@ack', '@@cal', '@@exit']) assert.ok(words.has(w), w);
  const tune = golden.scenarios.find((s) => s.name === 'tune');
  assert.equal(tune.sounds.filter((s) => s[1] === 'tone').length, 11, 'the eleven notes of the tune');
  assert.equal(golden.scenarios.filter((s) => s.name.startsWith('instrument-')).length, 7);
});

test('the virtual robot starts at rest, rolls when told, and a message changes its speed', () => {
  const robot = new VirtualRobot({ floor: [{ c: 'r', mm: 400 }] });
  const first = robot.start({ speed: 100 });
  assert.deepEqual(first.lines.slice(0, 1), ['@@hello 1']);
  for (let i = 0; i < 50; i++) robot.tick();
  const x0 = robot.body.x;
  robot.pushFrames(encodeMessage([speedItem(200), commandItem(CMD.DRIVE)], 1));
  for (let i = 0; i < 60; i++) robot.tick();
  assert.ok(robot.body.x > x0 + 30);
  assert.equal(robot.body.left, 200);
  assert.deepEqual(robot.mode.rgb, [[16, 0, 0], [16, 0, 0], [16, 0, 0], [16, 0, 0]]);
});
