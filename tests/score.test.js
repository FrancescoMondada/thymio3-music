// The score, the strip it asks for, and the score the robot reads on it: the heart of the application. The last tests close the loop:
// the strip of a score, laid on the virtual floor and read by the virtual robot, must give the score back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanScore, scoreText, parseScore, EXAMPLES, stripesFromScore, stripLength, shoppingList, floorColourAt, stripesText, parseStripes,
  readScore, normalize, compare, speedCheck, tempo, startX,
} from '../src/score.js';
import { SCORE_MAX, NOTES, REST, mmPerUnit, separatorMm, noteOfColour, colourOfNote, TAIL_MM, STOP_BAR_MM, UNIT_MIN, UNIT_MAX } from '../src/spec.js';
import { SimBackend } from '../src/sim/sim-backend.js';
import { Telemetry } from '../src/store.js';
import { CMD } from '../src/protocol.js';

const S = (text) => parseScore(text);
const bare = (list) => list.map(({ n, d }) => `${n}:${d}`).join(' ');
const strip = (score, unit = 40) => stripesFromScore(score, unit).map((s) => `${s.c}${s.mm}${s.sep ? '|' : ''}`).join(' ');

test('the six notes have the six colours of the firmware, from Do (red) to La (purple)', () => {
  assert.deepEqual(NOTES.map((n) => n.colour), ['r', 'y', 'g', 'c', 'b', 'p']);
  assert.deepEqual(NOTES.map((n) => n.freq), [261, 293, 329, 349, 392, 440]);
  for (const n of NOTES) assert.equal(noteOfColour(colourOfNote(n.n)), n.n);
  for (const c of ['w', 'k', '-', '?']) assert.equal(noteOfColour(c), REST);
  assert.equal(colourOfNote(REST), 'w');
});

test('a score as a short text and back', () => {
  const score = S('cd2z3e4fga');
  assert.equal(bare(score), '0:1 1:2 -1:3 2:4 3:1 4:1 5:1');
  assert.equal(scoreText(score), 'cd2z3e4fga');
  assert.deepEqual(S(''), []);
  for (const bad of ['h', 'c5', 'c0', '2c', 'c d', 'C', null, 'c'.repeat(SCORE_MAX + 1)]) assert.equal(S(bad), null, String(bad));
  assert.equal(cleanScore([{ n: 9, d: 1 }, { n: 0, d: 7 }, null, { n: 1, d: 2, extra: 1 }]).length, 1);
});

test('the examples are valid scores', () => {
  for (const x of EXAMPLES) assert.ok(S(x.text)?.length > 8, x.id);
});

test('a strip has one stripe for each note, as long as its beats, and white for a rest', () => {
  assert.equal(strip(S('cd2z3g4')), 'r40 y80 w120 b160');
  assert.equal(stripLength(stripesFromScore(S('cd2z3g4'), 40)), 400);
});

test('the same note twice has a white between, taken from the first one, so that the length stays that of the beats', () => {
  assert.equal(strip(S('ccd')), 'r25 w15| r40 y40');
  assert.equal(strip(S('ccc2')), 'r25 w15| r25 w15| r80');
  assert.equal(strip(S('czc')), 'r40 w40 r40');                       // a rest separates them already
  for (const unit of [30, 40, 100]) {
    const score = S('ccgg2z2z3aa');
    assert.equal(stripLength(stripesFromScore(score, unit)), score.reduce((s, e) => s + e.d * unit, 0), String(unit));
  }
  assert.equal(separatorMm(30), 12);
  assert.equal(separatorMm(100), 15);
});

test('two rests in a row are one white stripe, but a separator stays apart', () => {
  assert.equal(strip(S('czz2d')), 'r40 w120 y40');
});

test('what to cut: how many of each colour and length', () => {
  const list = shoppingList(stripesFromScore(S('ccd2c'), 40)).map((x) => `${x.count}x${x.c}${x.mm}`);
  assert.deepEqual(list, ['2xr40', '1xr25', '1xy80', '1xw15']);
});

test('the floor: white before, the stripes, white, the black bar, white', () => {
  const stripes = stripesFromScore(S('cd'), 40);
  const at = (x) => floorColourAt(stripes, x);
  assert.deepEqual([at(-1), at(0), at(39.9), at(40), at(79.9), at(80), at(80 + TAIL_MM - 0.1), at(80 + TAIL_MM), at(80 + TAIL_MM + STOP_BAR_MM)], ['w', 'r', 'r', 'y', 'y', 'w', 'w', 'k', 'w']);
  assert.ok(startX() < 0);
});

test('a floor as a short text and back', () => {
  const text = 'r25w15y80k40';
  assert.equal(stripesText(parseStripes(text)), text);
  assert.deepEqual(parseStripes(''), []);
  for (const bad of ['r', 'x40', 'r4', 'r401', 'r4000', 'r40;', 'r40,y40', '40r', null, 'w40'.repeat(131)]) assert.equal(parseStripes(bad), null, String(bad));
});

const seg = (c, at) => ({ c, at });

test('a reading by rolling: lengths make beats, a short silence belongs to the note before, a long one is a rest', () => {
  const segments = [seg('w', 3), seg('r', 30), seg('w', 55), seg('r', 70), seg('y', 110), seg('w', 190), seg('g', 270), seg('-', 310)];
  assert.equal(bare(readScore(segments, { dist: 330, unit: 40 })), '0:1 0:1 1:2 -1:2 2:1');
});

test('while the reading goes on, the last note grows and is not judged for its length', () => {
  const segments = [seg('r', 0)];
  assert.deepEqual(readScore(segments, { dist: 10, unit: 40, active: true }), [{ n: 0, d: 1, open: true }]);
  assert.deepEqual(readScore(segments, { dist: 130, unit: 40, active: true }), [{ n: 0, d: 3, open: true }]);
  // a white that may still be a separator leaves it open; a long one closes it
  assert.equal(readScore([seg('r', 0), seg('w', 25)], { dist: 35, unit: 40, active: true })[0].open, true);
  assert.equal(readScore([seg('r', 0), seg('w', 40)], { dist: 80, unit: 40, active: true })[0].open, false);
  assert.equal(readScore(segments, { dist: 999, unit: 40 })[0].d, 4, 'four beats at most');
});

test('a reading by hand keeps only the notes', () => {
  const segments = [seg('r', 0), seg('-', 0), seg('r', 0), seg('w', 0), seg('b', 0)];
  assert.equal(bare(readScore(segments, { unit: 40, mode: 'hand' })), '0:1 0:1 4:1');
});

test('the wanted score as the robot can tell it: no rest at the ends, rests together', () => {
  assert.equal(bare(normalize(S('zcz2z3dz'))), '0:1 -1:4 1:1');
  assert.deepEqual(normalize(S('zcz2d4z'), { notesOnly: true }).map((e) => [e.n, e.d, e.from]), [[0, 1, 1], [1, 1, 3]]);
});

test('the comparison says where the reading differs', () => {
  const score = S('cde2');
  const read = (text, openLast = false) => S(text).map((e, i, all) => ({ ...e, open: openLast && i === all.length - 1 }));
  assert.equal(compare(score, [], { active: true }).status, 'waiting');
  assert.equal(compare(score, read('cd'), { active: true }).status, 'sofar');
  assert.equal(compare(score, read('cde'), { active: false }).status, 'rhythm');
  assert.equal(compare(score, read('cde', true), { active: true }).status, 'sofar', 'the note still sounding is not judged for its length');
  assert.equal(compare(score, read('cde2'), { active: false }).status, 'done');
  assert.equal(compare(score, read('cde2', true), { active: true }).status, 'sofar');
  const wrong = compare(score, read('cge2'), { active: false });
  assert.deepEqual([wrong.status, wrong.at, wrong.marks], ['wrong', 1, ['ok', 'wrong', 'ok']]);
  const extra = compare(score, read('cde2a'), { active: false });
  assert.deepEqual([extra.status, extra.at], ['extra', 3]);
  assert.equal(compare(score, read('cd'), { active: false }).status, 'short');
  assert.equal(compare([], read('cd'), { active: false }).status, 'none');
  assert.equal(compare(score, read('cde'), { mode: 'hand' }).status, 'done', 'by hand the lengths do not count');
});

test('the speed at which the short stripes are no longer safe', () => {
  const k = mmPerUnit();
  const stripes = stripesFromScore(S('ccd'), 40);          // the shortest is the white of 15 mm: 0.3 s -> 50 mm/s
  const { safe } = speedCheck(stripes, 100, k);
  assert.equal(safe % 25, 0);
  assert.ok(15 / (safe * k) >= 0.3 && 15 / ((safe + 25) * k) < 0.3);
  assert.equal(speedCheck(stripes, safe, k).tooFast, false);
  assert.equal(speedCheck(stripes, safe + 25, k).tooFast, true);
  assert.equal(speedCheck([], 500, k).tooFast, false);
  assert.equal(tempo(40, 100, k), Math.round((60 * 100 * k) / 40));
});

// ---- the loop closed: the strip of a score read by the virtual robot gives the score back -------------------------------------
function readOnTheFloor(score, { unit = 40, speed = 100, instrument = 0, mutate = null } = {}) {
  const store = new Telemetry({ score, unit, speed, instrument });
  const sim = new SimBackend((ev) => store.push(ev));
  sim.setFloor(mutate ? mutate(store.stripes()) : store.stripes());
  sim.start({ speed, instrument });
  store.startReading('drive');
  sim.apply({ command: CMD.DRIVE });
  const seconds = (stripLength(store.stripes()) + 300) / (speed * mmPerUnit()) + 2;
  for (let ms = 0; ms < seconds * 1000; ms += 100) sim.advance(100);
  return { store, sim, read: store.read() };
}

test('each example, laid on the floor and read, comes back exactly, at the speeds that are safe', () => {
  for (const x of EXAMPLES) {
    for (const [unit, speed] of [[40, 50], [40, 100], [40, 150], [30, 100], [60, 150], [100, 150]]) {
      const score = S(x.text);
      assert.equal(speedCheck(stripesFromScore(score, unit), speed, mmPerUnit()).tooFast, false, `${unit} ${speed}`);
      const { store, read } = readOnTheFloor(score, { unit, speed });
      assert.equal(store.s.edge, true, 'stopped on the black');
      assert.equal(bare(read), bare(normalize(score)), `${x.id} unit ${unit} speed ${speed}`);
      assert.equal(compare(score, read, { active: store.readingGoesOn() }).status, 'done', `${x.id} unit ${unit} speed ${speed}`);
    }
  }
});

test('scores drawn at random come back exactly (rests, long notes, repeated notes)', () => {
  let seed = 7;
  const rand = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let round = 0; round < 60; round++) {
    const score = Array.from({ length: 1 + rand(12) }, () => ({ n: rand(8) === 0 ? REST : rand(6), d: 1 + rand(4) }));
    if (!normalize(score).length) continue;
    // two rests in a row would make a silence longer than a score can say: the comparison caps them the same way on both sides
    const unit = UNIT_MIN + 5 * rand((UNIT_MAX - UNIT_MIN) / 5 + 1);
    const { safe } = speedCheck(stripesFromScore(score, unit), 0, mmPerUnit());
    const speed = 50 + 25 * rand((safe - 50) / 25 + 1);
    const { store, read } = readOnTheFloor(score, { unit, speed });
    assert.equal(bare(read), bare(normalize(score)), `round ${round}: ${scoreText(score)} unit ${unit} speed ${speed}`);
    assert.equal(compare(score, read, { active: store.readingGoesOn() }).status, 'done', `round ${round}: ${scoreText(score)}`);
  }
});

test('every instrument reads the same score', () => {
  const score = S('ccggaag2');
  for (let instrument = 0; instrument < 7; instrument++) assert.equal(bare(readOnTheFloor(score, { instrument }).read), bare(score), String(instrument));
});

test('a stripe of the wrong colour on the floor is found', () => {
  const score = S('cdefg');
  const { store, read } = readOnTheFloor(score, { mutate: (stripes) => stripes.map((s, i) => (i === 2 ? { ...s, c: 'b' } : s)) });
  const result = compare(score, read, { active: store.readingGoesOn() });
  assert.deepEqual([result.status, result.at, read[2].n], ['wrong', 2, 4]);
});

test('without the white between two identical notes the robot hears only one: that is why it is there', () => {
  const { read } = readOnTheFloor(S('ccd'), { mutate: (stripes) => stripes.filter((s) => !s.sep).map((s) => (s.c === 'r' ? { ...s, mm: 40 } : s)) });
  assert.equal(bare(read), '0:2 1:1');
});
