// The link to a real robot, without Bluetooth: RobotBackendCore talks to the demonstration robot (src/dev/fake-thymio.js), which runs
// the JavaScript twin of the mode on the virtual robot. What the "robot" prints goes back through the stdout notifications.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// the browser the fake robot expects
globalThis.document = new EventTarget();
globalThis.window = globalThis;
const kept = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) }, configurable: true });

const fake = await import('../src/dev/fake-thymio.js');
const { RobotBackendCore, runArgs, mergeChange } = await import('../src/robot/robot-backend-core.js');
const { buildModuleFrom, moduleNameFor } = await import('../src/script-core.js');
const { Telemetry } = await import('../src/store.js');
const { CMD } = await import('../src/protocol.js');
const { parseScore, stripesFromScore, normalize, compare, startX } = await import('../src/score.js');

const here = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = fs.readFileSync(path.join(here, '..', 'src', 'py', 'musician_mode.py'), 'utf8');
const MODULE_TEXT = buildModuleFrom(SOURCE);
const MODULE = { name: moduleNameFor(MODULE_TEXT), text: MODULE_TEXT };
const EV = { connected: 'thymio-connected', manualReconnect: 'thymio-prompt-manual-reconnection', stdout: 'thymio-std-out-values', pyStatus: 'thymio-python-execution-status', pyLoad: 'thymio-python-load-result' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, ms = 8000) => {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await wait(5); }
};

window.fakeRobot.flags.byteMs = 0.01;       // a module of 10 KB in a tenth of a second
window.fakeRobot.flags.slow = 8;            // the robot's clock goes 8 times faster

const SCORE = parseScore('cdeefgz2c2');
const place = () => { window.fakeRobot.floor(stripesFromScore(SCORE, 40)); window.fakeRobot.place(startX()); };

function link(options = {}, tele = null) {
  const events = [];
  const log = [];
  const core = new RobotBackendCore((e) => { events.push(e); tele?.push(e); }, {
    thymio: fake, events: EV, module: MODULE, doc: document, win: new EventTarget(), onLog: (kind, text) => log.push([kind, text]),
    liveAckMs: 500, helloTimeoutMs: 3000, moduleHelloTimeoutMs: 3000, haltTimeoutMs: 1500, unknownHaltMs: 300, ...options,
  });
  core.attach();
  return { core, events, log, last: (type) => events.filter((e) => e.type === type).at(-1) };
}

async function connected(options, tele) {
  const l = link(options, tele);
  await l.core.connect();
  await until(() => l.events.some((e) => e.type === 'conn' && e.status === 'connected'));
  return l;
}

const done = async (l) => { await l.core.stop(); await fake.stopScriptExecution(); l.core.detach(); };       // (and whatever the link left running on the robot)

test('the module is small enough to be sent, and its name fits the robot', () => {
  assert.ok(MODULE_TEXT.length < 12000, String(MODULE_TEXT.length));
  assert.match(MODULE.name, /^music_[0-9a-f]{8}$/);
  assert.ok(`${MODULE.name}.py`.length <= 30);
  assert.match(MODULE_TEXT, /\ndef run\(speed=None,instrument=None,go=None\)|\ndef run\(speed=None, instrument=None, go=None\)/);
});

test('connect, install the module once, start the mode: the robot says hello, its calibration and its settings, at rest', async () => {
  const l = await connected();
  await l.core.start({ speed: 175, instrument: 3 });
  assert.ok(l.events.some((e) => e.type === 'hello'));
  await until(() => l.last('cal') && l.last('speed') && l.last('n'));
  assert.equal(l.last('speed').speed, 175);
  assert.equal(l.last('instr').instrument, 3);
  assert.equal(l.last('n').state, 'idle');
  assert.ok(window.fakeRobot.files.includes(`${MODULE.name}.py`), 'the module is on the robot');
  assert.ok(l.log.some(([, t]) => /launcher/.test(t)), 'started by the two-line launcher');
  await done(l);
});

test('a tune is read: told to roll, the robot says what it hears and the page writes the score', async () => {
  const tele = new Telemetry({ score: SCORE });
  const l = await connected({}, tele);
  place();
  await l.core.start({ speed: 100, instrument: 0 });
  tele.startReading('drive');
  await l.core.apply({ speed: 100, instrument: 0, command: CMD.DRIVE });
  assert.ok(l.last('live-ok'), 'acknowledged');
  await until(() => tele.s.edge && !tele.readingGoesOn(), 25000);
  assert.deepEqual(tele.read().map((e) => [e.n, e.d]), normalize(SCORE).map((e) => [e.n, e.d]));
  assert.equal(compare(SCORE, tele.read(), { active: false }).status, 'done');
  await l.core.apply({ command: CMD.STOP });
  await until(() => l.last('n').state === 'idle');
  await done(l);
});

test('the one-shot lines may be lost (a burst of the robot): the lines every 100 ms are enough', async () => {
  const tele = new Telemetry({ score: SCORE });
  const l = await connected({}, tele);
  place();
  window.fakeRobot.flags.lose = /^@@(p |state|ack)/;
  await l.core.start({ speed: 100 });
  tele.startReading('drive');
  await l.core.apply({ command: CMD.DRIVE });
  await until(() => tele.s.edge && !tele.readingGoesOn(), 25000);
  window.fakeRobot.flags.lose = null;
  assert.equal(l.events.filter((e) => e.type === 'p').length, 0, 'the page did not hear them');
  assert.equal(l.events.filter((e) => e.type === 'live-failed').length, 0, '"@@n drive" is an answer too');
  assert.equal(compare(SCORE, tele.read(), { active: false }).status, 'done');
  await done(l);
});

test('the instrument and the speed are changed while the robot rolls, and the wheels keep their speed', async () => {
  const l = await connected();
  window.fakeRobot.floor([{ c: 'w', mm: 400 }, { c: 'w', mm: 400 }]);
  window.fakeRobot.place(startX());
  await l.core.start({ speed: 50 });
  await l.core.apply({ command: CMD.DRIVE });
  await until(() => l.last('n')?.state === 'drive');
  await l.core.apply({ instrument: 5 });
  await l.core.apply({ speed: 125 });
  await until(() => l.last('n').instrument === 5 && l.last('n').speed === 125);
  assert.equal(l.last('n').state, 'drive', 'still reading');
  await done(l);
});

test('frames that are lost: the mode is started again with the change, and the reading starts all the same', async () => {
  const l = await connected({ liveAckMs: 250 });
  await l.core.start({ speed: 100 });
  await until(() => l.last('speed'));
  window.fakeRobot.flags.live = 'drop';
  const restarted = new Promise((resolve) => setTimeout(() => { window.fakeRobot.flags.live = 'ok'; resolve(); }, 1300));
  const sent = l.core.apply({ speed: 150, instrument: 2, command: CMD.DRIVE });
  await restarted;
  await sent;
  await until(() => l.events.some((e) => e.type === 'live-failed'));
  await until(() => l.last('n')?.state === 'drive' && l.last('n').speed === 150 && l.last('n').instrument === 2, 12000);
  await done(l);
});

test('changes that come quickly are merged; a command keeps its place after them', () => {
  const list = [];
  mergeChange(list, { speed: 125 });
  mergeChange(list, { speed: 150, instrument: 2 });
  mergeChange(list, { command: CMD.DRIVE });
  mergeChange(list, { speed: 200 });
  assert.deepEqual(list, [{ speed: 150, instrument: 2, command: CMD.DRIVE }, { speed: 200 }]);
});

test('runArgs: the arguments of the launcher', () => {
  assert.equal(runArgs({}), '100, 0, 0');
  assert.equal(runArgs({ speed: 9999, instrument: 9, go: 1 }), '500, 0, 1');
  assert.equal(runArgs({ speed: 75, instrument: 4, go: 2 }), '75, 4, 2');
  assert.equal(runArgs({ go: 7 }), '100, 0, 0');
});
