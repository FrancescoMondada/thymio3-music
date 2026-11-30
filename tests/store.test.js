import test from 'node:test';
import assert from 'node:assert/strict';
import { Telemetry, HISTORY_MAX } from '../src/store.js';
import { parseScore, scoreText, startX } from '../src/score.js';
import { REST, SCORE_MAX, DEFAULT_SPEED, UNIT_DEFAULT, mmPerUnit } from '../src/spec.js';

const make = (text = '', more = {}) => new Telemetry({ score: parseScore(text), ...more });
const stripesText = (stripes) => stripes.map((s) => `${s.c}${s.mm}`).join('');

test('a new page: an empty score, the default beat and speed', () => {
  const t = new Telemetry();
  assert.deepEqual([t.s.score, t.s.unit, t.s.speed, t.s.instrument, t.s.x], [[], UNIT_DEFAULT, DEFAULT_SPEED, 0, startX()]);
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

test('the strip on the floor follows the score and the length of a beat', () => {
  const t = make('cd');
  assert.equal(stripesText(t.stripes()), 'r40y40');
  assert.equal(t.stripes(), t.stripes(), 'the same score gives the same list');
  t.addNote(2);
  assert.equal(stripesText(t.stripes()), 'r40y40g40');
  t.setUnit(50);
  assert.equal(stripesText(t.stripes()), 'r50y50g50');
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

test('a key changes the chosen note, as long as it was; with none chosen it is added at the end', () => {
  const t = make('c2d');
  t.select(0);
  assert.equal(t.writeNote(4), true);
  assert.equal(scoreText(t.s.score), 'g2d');
  assert.equal(t.s.selected, 0, 'still chosen: another key changes it again');
  t.writeNote(-1);
  assert.equal(scoreText(t.s.score), 'z2d');
  assert.equal(t.writeNote(9), false);
  t.select(0);
  t.writeNote(2);
  assert.equal(scoreText(t.s.score), 'z2de2', 'added, with the length last shown');
});

test('a note is added after the chosen one, the same as it, and becomes the chosen one', () => {
  const t = make('c2d');
  assert.equal(t.insertNote(), false, 'none is chosen');
  t.select(0);
  assert.equal(t.insertNote(), true);
  assert.equal(scoreText(t.s.score), 'c2c2d');
  assert.equal(t.s.selected, 1);
  t.writeNote(2);
  assert.equal(scoreText(t.s.score), 'c2e2d');
});

test('after a note is erased, the length shown is the one of the note then chosen', () => {
  const t = make('c4d');
  t.select(1);
  t.removeNote();
  assert.deepEqual([t.s.selected, t.s.beats], [0, 4]);
});

test('with nothing written, a reading that has ended is written down, and its notes are changed like any others', () => {
  const t = make();
  t.startReading('hand');
  t.push(n({ state: 'hand', seq: 1, shown: 'b' }));
  t.push(n({ state: 'hand', seq: 2, shown: 'g' }));
  assert.equal(t.takeReading(), false, 'the robot still reads');
  t.push({ type: 'state', state: 'idle' });
  assert.equal(t.takeReading(), true);
  assert.deepEqual(t.s.score.map((e) => e.n), [4, 2]);
  assert.equal(t.s.taken, true);
  assert.equal(t.read().length, 0, 'the reading is now the score: nothing to compare it with');
  t.push({ type: 'p', run: 1, seq: 3, shown: 'r', onset: 0 });
  assert.equal(t.read().length, 0, 'a late line of that reading is not heard');
  t.select(1);
  assert.equal(t.s.taken, false);
  t.writeNote(0);
  assert.deepEqual(t.s.score.map((e) => e.n), [4, 0]);
});

test('a reading does not take the place of what is written, unless asked', () => {
  const t = make('c');
  t.push(n({ seq: 1, shown: 'b' }));
  t.push({ type: 'state', state: 'idle' });
  assert.equal(t.takeReading(), false);
  assert.equal(scoreText(t.s.score), 'c');
});

test('an erased score does not fill again with what was read, and "undo" brings it back', () => {
  for (const erase of [(t) => t.clearScore(), (t) => t.removeNote()]) {
    const t = make('c');
    t.push(n({ seq: 1, shown: 'b' }));
    t.push({ type: 'state', state: 'idle' });
    erase(t);
    assert.deepEqual(t.s.score, []);
    assert.equal(t.read().length, 0);
    assert.equal(t.takeReading(), false);
    t.undo();
    assert.equal(scoreText(t.s.score), 'c');
  }
});

test('a new reading begins with no note chosen', () => {
  const t = make('cd');
  t.select(1);
  t.startReading('drive');
  assert.equal(t.s.selected, -1);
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

test('a note is added before the chosen one too, and nothing is added to a full score', () => {
  const t = make('c2d');
  t.select(1);
  assert.equal(t.insertNote(-1), true);
  assert.deepEqual([scoreText(t.s.score), t.s.selected], ['c2dd', 1]);
  while (t.dropNote(0, 0));
  assert.equal(t.s.score.length, SCORE_MAX);
  t.select(3);
  assert.equal(t.insertNote(1), false);
});

test('a bar put down on the score goes to that place, with the length shown, and none stays chosen', () => {
  const t = make('cd');
  t.select(0);
  t.setBeats(2);
  assert.equal(t.dropNote(4, 1), true);
  assert.deepEqual([scoreText(t.s.score), t.s.selected], ['c2g2d', -1]);
  t.dropNote(REST, 99);
  t.dropNote(2, -3);
  assert.equal(scoreText(t.s.score), 'e2c2g2dz2');
  assert.equal(t.dropNote(9, 0), false);
});

test('the note of a pastille or of the eraser goes, and another chosen one stays chosen', () => {
  const t = make('cdefg');
  t.select(3);
  t.eraseNote(1);
  assert.deepEqual([scoreText(t.s.score), t.s.selected], ['cefg', 2]);
  t.eraseNote(3);
  assert.deepEqual([scoreText(t.s.score), t.s.selected], ['cef', 2]);
  t.eraseNote(2);
  assert.deepEqual([scoreText(t.s.score), t.s.selected], ['ce', -1]);
  t.eraseNote(7);
  assert.equal(scoreText(t.s.score), 'ce');
  t.undo();
  assert.equal(scoreText(t.s.score), 'cef');
});

test('a note is carried to another place; the chosen note stays the same note', () => {
  const t = make('cdefg');
  t.moveTo(0, 3);
  assert.equal(scoreText(t.s.score), 'decfg');
  t.moveTo(4, 0);
  assert.equal(scoreText(t.s.score), 'gdecf');
  const steps = t.s.history.length;
  t.moveTo(1, 1);
  t.moveTo(1, 2);
  t.moveTo(9, 0);
  assert.deepEqual([scoreText(t.s.score), t.s.history.length], ['gdecf', steps], 'put back where it was: nothing changes');
  // every pair of places, with every note chosen
  for (let chosen = 0; chosen < 5; chosen++) {
    for (let from = 0; from < 5; from++) {
      for (let gap = 0; gap <= 5; gap++) {
        const one = make('cdefg');
        one.select(chosen);
        const note = one.s.score[chosen].n;
        const carried = one.s.score[from].n;
        const before = one.s.score[gap]?.n;
        one.moveTo(from, gap);
        assert.equal(one.s.score[one.s.selected].n, note, `${chosen} ${from} ${gap}`);
        if (gap !== from && gap !== from + 1) assert.equal(one.s.score[one.s.score.findIndex((e) => e.n === carried) + 1]?.n, before, `${from} ${gap}`);
      }
    }
  }
});
