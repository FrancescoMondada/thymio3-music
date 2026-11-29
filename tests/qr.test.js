import test from 'node:test';
import assert from 'node:assert/strict';
import { qrMatrix, qrPath, readQr } from '../src/qr.js';
import { encodeConfig, APP_LINKS } from '../src/share.js';
import { parseScore, EXAMPLES } from '../src/score.js';
import { SCORE_MAX, STRIPES_MAX } from '../src/spec.js';

// The matrix as the image a camera would see: dark modules black on white, a quiet zone of 4 modules, `k` pixels a module
function picture(code, k = 6, quiet = 4) {
  const side = (code.size + 2 * quiet) * k;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let r = 0; r < code.size; r++) {
    for (let c = 0; c < code.size; c++) {
      if (!code.dark(r, c)) continue;
      for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
        const i = (((r + quiet) * k + y) * side + (c + quiet) * k + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
  }
  return { data, width: side, height: side };
}

const tune = encodeConfig({ lang: 'fr', showName: false, score: parseScore(EXAMPLES[0].text), unit: 40, speed: 100, instrument: 0 });
const biggest = encodeConfig({ lang: 'en', showName: true, score: Array.from({ length: SCORE_MAX }, () => ({ n: 5, d: 4 })), unit: 100, speed: 500, instrument: 6, floor: Array.from({ length: STRIPES_MAX }, (_, i) => ({ c: 'rygcbpwk'[i % 8], mm: 400 - i })) });      // the longest score and the longest floor together

test('a code is read back as the text it was made for', async () => {
  for (const text of [tune, biggest, 'T3M1;s=c', encodeConfig({ speed: 100, instrument: 1 })]) {
    const code = qrMatrix(text);
    assert.ok(code, text);
    assert.equal(await readQr(picture(code)), text);
  }
});

test('the code of a usual configuration is a small one, easy to scan across a room; the biggest one still is readable', () => {
  assert.ok(qrMatrix(tune).size <= 41, `${qrMatrix(tune).size} modules a side`);
  assert.ok(qrMatrix(biggest).size <= 105, `${qrMatrix(biggest).size} modules a side`);
});

test('a text that does not fit gives no code, and an image without a code gives no text', async () => {
  assert.equal(qrMatrix('x'.repeat(5000)), null);
  const blank = { data: new Uint8ClampedArray(100 * 100 * 4).fill(255), width: 100, height: 100 };
  assert.equal(await readQr(blank), null);
});

test('the path draws exactly the dark modules', () => {
  const code = qrMatrix('T3M1;s=c');
  const path = qrPath(code);
  let area = 0;
  for (const m of path.matchAll(/h(\d+)v1/g)) area += Number(m[1]);
  let dark = 0;
  for (let r = 0; r < code.size; r++) for (let c = 0; c < code.size; c++) if (code.dark(r, c)) dark++;
  assert.equal(area, dark);
});

test('the links to the application are read back, and are small codes', async () => {
  for (const [kind, link] of Object.entries(APP_LINKS)) {
    const code = qrMatrix(link);
    assert.ok(code, kind);
    assert.equal(await readQr(picture(code)), link, kind);
    assert.ok(code.size <= 45, `${kind}: ${code.size} modules a side`);
  }
});
