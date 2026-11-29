import test from 'node:test';
import assert from 'node:assert/strict';
import { Telemetry, HISTORY_MAX } from '../src/store.js';
import { parseScore, scoreText, stripesText, startX } from '../src/score.js';
import { SCORE_MAX, DEFAULT_SPEED, UNIT_DEFAULT, mmPerUnit } from '../src/spec.js';

const make = (text = '', more = {}) => new Telemetry({ score: parseScore(text), ...more });

test('a new page: an empty score, the default beat and speed', () => {
  const t = new Telemetry();
  assert.deepEqual([t.s.score, t.s.unit, t.s.speed, t.s.instrument, t.s.floor, t.s.x], [[], UNIT_DEFAULT, DEFAULT_SPEED, 0, null, startX()]);
  assert.deepEqual([new Telemetry({ unit: 'x', speed: 9999, instrument: -1, beats: 7 }).s].map((s) => [s.unit, s.speed, s.instrument, s.beats]), [[40, 500, 0, 1]]);
});

test('notes are added at the end, or after the chosen one, with the chosen length', () => {
  const t = make();
  t.addNote(0);
  t.setBeats(2);
  t.addNote(1);
  assert.equal(scoreText(t.s.score), 'cd2');
  t.select(0);
  assert.equal(t.s.beats, 1, 'choosing a note shows its length');
  t.addNote(-1);
  t.addNote(5);
  assert.equal(scoreText(t.s.score), 'czad2');
  assert.equal(t.s.selected, 2);
  assert.equal(t.addNote(9), false);
});

test('the chosen note: its length, its pitch, its place, and it can go', () => {
  const t = make('cde');
  t.select(1);
  t.setBeats(4);
  t.shiftPitch(1);
  t.moveNote(1);
  assert.equal(scoreText(t.s.score), 'cee4');
  assert.equal(t.s.selected, 2);
  t.shiftPitch(10);
  assert.equal(scoreText(t.s.score), 'cea4');
  t.removeNote();
  assert.equal(scoreText(t.s.score), 'ce');
  assert.equal(t.s.selected, 1);
  t.select(1);
  assert.equal(t.s.selected, -1, 'a second touch lets it go');
  t.removeNote();
  assert.equal(scoreText(t.s.score), 'c', 'with nothing chosen the last one goes');
});

test('a rest keeps no pitch, and the score has a largest size', () => {
  const t = make('z');
  t.select(0);
  t.shiftPitch(1);
  assert.equal(scoreText(t.s.score), 'z');
  const full = make('c'.repeat(SCORE_MAX));
  assert.equal(full.addNote(0), false);
});

test('undo brings back the scores, one by one, a limited number', () => {
  const t = make('c');
  t.addNote(1);
  t.clearScore();
  assert.deepEqual(t.s.score, []);
  t.undo();
  assert.equal(scoreText(t.s.score), 'cd');
  t.undo();
  assert.equal(scoreText(t.s.score), 'c');
  t.undo();
  assert.equal(scoreText(t.s.score), 'c');
  for (let i = 0; i < 100; i++) { t.addNote(0); t.removeNote(); }
  assert.equal(t.s.history.length, HISTORY_MAX);
});

test('the floor follows the score until the person moves a card, and can follow it again', () => {
  const t = make('cd');
  assert.equal(stripesText(t.stripes()), 'r40y40');
  assert.equal(t.stripes(), t.stripes(), 'the same score gives the same list');
  t.setStripeColour(1, 'b');
  t.addNote(2);
  assert.equal(stripesText(t.stripes()), 'r40b40');
  t.resizeStripe(0, 5);
  t.addStripe('p');
  t.removeStripe(1);
  assert.equal(stripesText(t.stripes()), 'r45p40');
  t.setFloor(null);
  assert.equal(stripesText(t.stripes()), 'r40y40g40');
});

const n = (over) => ({ type: 'n', ms: 0, state: 'drive', instrument: 0, speed: 100, seen: 'r', shown: 'r', run: 1, seq: 1, onset: 0, dist: 0, edge: false, ...over });
const units = (mm) => Math.round((mm * 1000) / mmPerUnit());

test('the reading is built from the lines every 100 ms, and the one-shot lines add nothing twice', () => {
  const t = make('cd');
  t.startReading('drive');
  t.push(n({ seq: 0, shown: '-' }));
  t.push(n({ seq: 1, shown: 'r', onset: units(0), dist: units(20) }));
  t.push({ type: 'p', run: 1, seq: 1, shown: 'r', onset: units(0) });
  t.push(n({ seq: 2, shown: 'y', onset: units(40), dist: units(60) }));
  assert.deepEqual(t.read().map((e) => [e.n, e.d]), [[0, 1], [1, 1]]);
  t.push({ type: 'state', state: 'idle' });
  assert.equal(t.read().at(-1).open, false);
});

test('the lines of the reading before are not taken for the new one', () => {
  const t = make('c');
  t.push(n({ run: 1, seq: 1 }));
  assert.equal(t.read().length, 1);
  t.startReading('drive');
  t.push(n({ run: 1, seq: 1 }));                       // still the old one, on its way
  assert.equal(t.read().length, 0);
  t.startReading('drive');                             // pressed twice: the old one stays ignored
  t.push(n({ run: 1, seq: 1 }));
  assert.equal(t.read().length, 0);
  t.push(n({ run: 2, seq: 1, shown: 'b' }));
  assert.deepEqual(t.read().map((e) => e.n), [4]);
});

test('a mode that starts again counts its readings from 1 again: they are heard', () => {
  const t = make('c');
  t.push(n({ run: 1, seq: 1 }));
  t.startReading('drive');
  t.push({ type: 'hello' });
  t.push(n({ run: 1, seq: 1, shown: 'g' }));
  assert.deepEqual(t.read().map((e) => e.n), [2]);
});

test('the reading stops growing once the robot waits on the black after the last colour', () => {
  const t = make('c');
  t.push(n({ seq: 1, shown: 'r', dist: units(20) }));
  assert.equal(t.readingGoesOn(), true);
  t.push(n({ seq: 1, shown: 'r', dist: units(30), edge: true }));
  assert.equal(t.readingGoesOn(), true, 'on an edge while a colour sounds: it may go on');
  t.push(n({ seq: 2, shown: 'w', onset: units(40), dist: units(55), edge: true }));
  assert.equal(t.readingGoesOn(), false);
  assert.equal(t.read()[0].open, false);
});

test('what was read becomes the score', () => {
  const t = make('c');
  t.push(n({ run: 1, seq: 1, shown: 'b', dist: units(80) }));
  t.push({ type: 'state', state: 'idle' });
  t.copyReading();
  assert.equal(scoreText(t.s.score), 'g2');
  t.undo();
  assert.equal(scoreText(t.s.score), 'c');
});

test('a choice the person has just made is not taken back by the robot\'s older word', () => {
  const t = make();
  t.chooseSpeed(150, 1000);
  t.chooseInstrument(2, 1000);
  t.push(n({ speed: 100, instrument: 0 }), 1500);
  assert.deepEqual([t.s.speed, t.s.instrument], [150, 2]);
  t.sending(1);
  t.push({ type: 'speed', speed: 125 }, 9000);
  assert.equal(t.s.speed, 150);
  t.sending(-1);
  t.push(n({ speed: 175, instrument: 4 }), 9000);        // the robot's arrows
  assert.deepEqual([t.s.speed, t.s.instrument], [175, 4]);
});

test('a change of robot keeps what the person made, not what the robot said', () => {
  const t = make('cde', { speed: 200 });
  t.push(n({ run: 1, seq: 1, speed: 200 }));
  t.push({ type: 'cal', fw: 8142712, bw: 8000000 });
  t.clear();
  assert.equal(scoreText(t.s.score), 'cde');
  assert.equal(t.s.speed, 200);
  assert.deepEqual([t.read(), t.s.cal.known, t.s.state], [[], false, 'idle']);
});
