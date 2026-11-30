// Where things are in the page's picture: a note is above its stripe, the lines follow each other along the floor, and the robot that is
// dragged goes where it is drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  layoutTrack, zoomFor, stripPieces, rowOfMm, xOfMm, robotSpot, mmAtPoint, readingMarks, gapAt, pastilleSpots,
  ROW_H, STRIP_Y, STRIP_H, LEFT, MIN_WIDTH, ZOOM_MOST, ZOOM_MIN, PASTILLE_R, PASTILLE_APART, PASTILLE_Y, FOOT_W, PLUS_R,
} from '../src/track.js';
import { EXAMPLES, parseScore, stripesFromScore, stripLength, compare, startX } from '../src/score.js';
import { REST, SCORE_MAX, TAIL_MM, STOP_BAR_MM, UNIT_MIN, UNIT_MAX } from '../src/spec.js';

let seed = 11;
const rand = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const random = (len) => Array.from({ length: len }, () => ({ n: rand(7) - 1, d: 1 + rand(4) }));
const scores = [...EXAMPLES.map((x) => parseScore(x.text)), parseScore('c'), parseScore('c4c4'), parseScore('c3d4e4'), random(SCORE_MAX), ...Array.from({ length: 40 }, () => random(1 + rand(20)))];
const widths = [262, 300, 336, 420, 700, 810, 1200];

const each = (fn) => {
  for (const score of scores) for (const width of widths) for (const unit of [UNIT_MIN, 40, UNIT_MAX]) fn(score, layoutTrack(score, width, unit), unit);
};

test('every note is on one line, inside the picture, in order, and the lines follow each other along the floor', () => {
  each((score, layout, unit) => {
    assert.equal(layout.items.length, score.length);
    layout.items.forEach((it, i) => {
      assert.equal(it.i, i);
      assert.ok(it.x >= LEFT && it.x + it.w <= layout.width + 0.5, `${i}: ${it.x} ${it.w} ${layout.width}`);
      assert.ok(i === 0 || it.row >= layout.items[i - 1].row);
    });
    assert.equal(layout.rows[0].mm0, 0);
    layout.rows.forEach((row, r) => { if (r) assert.equal(row.mm0, layout.rows[r - 1].mm1); });
    const length = score.reduce((s, e) => s + e.d, 0) * unit + TAIL_MM + STOP_BAR_MM;
    assert.equal(layout.rows.at(-1).mm1, length);
    assert.ok(layout.end.x + (TAIL_MM + STOP_BAR_MM) * layout.ppm <= layout.width + 0.5, 'the end of the strip fits');
    assert.equal(layout.height, layout.rows.length * ROW_H);
  });
});

test('a note is exactly above its stripe: both begin at the same place', () => {
  each((score, layout, unit) => {
    const pieces = stripPieces(layout, stripesFromScore(score, unit));
    let mm = 0;
    score.forEach((e, i) => {
      const it = layout.items[i];
      assert.equal(rowOfMm(layout, mm), it.row);
      assert.ok(Math.abs(xOfMm(layout, it.row, mm) - it.x) < 1e-6);
      // (two rests in a row are one white stripe: it begins above the first)
      if (!(e.n === REST && i && score[i - 1].n === REST)) assert.ok(pieces.some((p) => p.from === i && p.row === it.row && Math.abs(p.x - it.x) < 1e-6), `${i}`);
      mm += e.d * unit;
    });
  });
});

test('the pieces of the strip are the whole strip and its end, each stripe with its length written once', () => {
  each((score, layout, unit) => {
    const stripes = stripesFromScore(score, unit);
    const pieces = stripPieces(layout, stripes);
    const px = pieces.reduce((s, p) => s + p.w, 0);
    assert.ok(Math.abs(px - (stripLength(stripes) + TAIL_MM + STOP_BAR_MM) * layout.ppm) < 1e-6);
    assert.equal(pieces.filter((p) => p.label).length, stripes.length + 2);
    assert.deepEqual(pieces.filter((p) => p.tail && p.label).map((p) => p.c), ['w', 'k']);
    for (const p of pieces) assert.ok(p.x + p.w <= layout.width + 0.5);
  });
});

test('an empty score is one empty line, with no end', () => {
  const layout = layoutTrack([], 800, 40);
  assert.deepEqual([layout.rows.length, layout.items.length, layout.end, layout.height], [1, 0, null, ROW_H]);
  assert.deepEqual(stripPieces(layout, []), []);
});

test('the robot is drawn inside the picture, and dragged to where it is drawn', () => {
  each((score, layout) => {
    const length = layout.rows.at(-1).mm1;
    for (let mm = startX(); mm < length - 1; mm += 13) {
      const spot = robotSpot(layout, mm);
      assert.ok(spot.x >= 6 && spot.x <= layout.width - 6);
      const back = mmAtPoint(layout, spot.x, spot.row * ROW_H + STRIP_Y);
      assert.ok(Math.abs(back - mm) < 0.6, `${mm} -> ${back} (${layout.width})`);
    }
    // the start is far enough from the edge for the robot behind its sensor
    assert.ok(robotSpot(layout, startX()).x > 40);
    assert.ok(mmAtPoint(layout, -500, -500) >= -60);
    assert.ok(Number.isFinite(mmAtPoint(layout, 5000, 50000)));
  });
});

test('what was read is set under the note it is compared with, even when rests were merged; what is too much comes after', () => {
  const score = parseScore('zczzde');
  const read = [{ n: 0, d: 1 }, { n: REST, d: 2 }, { n: 3, d: 1 }, { n: 2, d: 1 }, { n: 5, d: 1 }];
  const { at, extra } = readingMarks(compare(score, read), read);
  assert.deepEqual(Object.keys(at).map(Number), [1, 2, 4, 5]);
  assert.deepEqual([at[1].mark, at[2].mark, at[4].mark, at[4].n, at[5].mark], ['ok', 'ok', 'wrong', 3, 'ok']);
  assert.deepEqual(extra.map((e) => [e.mark, e.n]), [['extra', 5]]);
});

test('the music is written large on every screen, never wider than it, and a whole line is seen on a low one', () => {
  // [the room of the score: width, height] of a computer, a large screen, a tablet both ways, a phone both ways
  const screens = [[1230, 420], [1560, 640], [1120, 400], [740, 640], [330, 380], [800, 170]];
  for (const [width, height] of screens) {
    const zoom = zoomFor(width, height);
    assert.ok(zoom >= 1 && zoom <= ZOOM_MOST, `${width}x${height}: ${zoom}`);
    assert.ok(MIN_WIDTH * zoom <= width + 1e-6, `${width}x${height}: ${zoom}`);
    assert.ok(ROW_H * zoom <= height + 1, `a whole line in ${width}x${height}: ${zoom}`);
  }
  assert.ok(zoomFor(1230, 420) > 1.7, 'on a computer, much larger than the drawing');
  assert.ok(zoomFor(740, 700) > 1.7, 'on a tablet held upright too');
});


test('a note carried over a note goes before it on its left half and after it on its right half', () => {
  each((score, layout) => {
    for (const it of layout.items) {
      const y = it.row * ROW_H + STRIP_Y;
      assert.deepEqual(gapAt(layout, it.x + 1, y), { at: it.i, row: it.row, x: it.x });
      const after = gapAt(layout, it.x + it.w - 1, y);
      assert.deepEqual([after.at, after.row], [it.i + 1, it.row]);
      assert.ok(Math.abs(after.x - it.x - it.w) < 1e-6);
    }
    // anywhere on the sheet there is a place
    for (const [x, y] of [[-100, -100], [5000, 50000], [0, layout.height - 1]]) {
      const g = gapAt(layout, x, y);
      assert.ok(g.at >= 0 && g.at <= score.length && g.row >= 0 && g.row < layout.rows.length && Number.isFinite(g.x), `${x} ${y}`);
    }
  });
  assert.deepEqual(gapAt(layoutTrack([], 800, 40), 300, 40), { at: 0, row: 0, x: LEFT });
});

test('the pastilles of a chosen note are inside the picture and its line, apart, and large enough for a finger', () => {
  assert.ok(PASTILLE_Y - PASTILLE_R >= STRIP_Y + STRIP_H + 3 && PASTILLE_Y + PASTILLE_R <= ROW_H - 3, 'under the colour');
  assert.ok(2 * PASTILLE_APART > 2 * PASTILLE_R, 'they do not touch');
  assert.ok(2 * PASTILLE_R * ZOOM_MIN >= 38, 'on the smallest screen');
  each((score, layout) => {
    for (const it of layout.items) {
      const s = pastilleSpots(layout, it);
      assert.ok(s.x - FOOT_W / 2 >= 0 && s.x + FOOT_W / 2 <= layout.width);
      assert.ok(s.x - FOOT_W / 2 <= it.x + 1 && s.x + FOOT_W / 2 >= it.x + it.w - 1 || it.w > FOOT_W, 'under its place');
      assert.ok(s.before >= PLUS_R && s.after <= layout.width - PLUS_R && s.after - s.before > 2 * PLUS_R);
    }
  });
});
