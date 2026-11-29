import test from 'node:test';
import assert from 'node:assert/strict';
import { PREFIX, MAX_TEXT, APP_URL, APP_LINKS, encodeConfig, decodeConfig, applyConfig } from '../src/share.js';
import { Telemetry } from '../src/store.js';
import { parseScore, parseStripes, scoreText } from '../src/score.js';
import { SCORE_MAX, STRIPES_MAX } from '../src/spec.js';

const full = { lang: 'fr', showName: false, score: parseScore('cccde2'), unit: 40, speed: 100, instrument: 0 };

test('the configuration is one short line: the format, then letter=value fields', () => {
  assert.equal(encodeConfig(full), `${PREFIX};l=fr;p=0;s=cccde2;u=40;v=100;i=0`);
  assert.equal(encodeConfig({ ...full, floor: parseStripes('r40w15y80') }), `${PREFIX};l=fr;p=0;s=cccde2;u=40;v=100;i=0;f=r40w15y80`);
  assert.equal(encodeConfig({}), PREFIX);
});

test('what is written is read back, whole', () => {
  for (const c of [full, { lang: 'de', showName: true, score: [], unit: 100, speed: 500, instrument: 6, floor: [] }, { ...full, floor: parseStripes('k5w400') }]) {
    assert.deepEqual(decodeConfig(encodeConfig(c)), c);
  }
});

test('numbers are brought back into their range when written', () => {
  assert.equal(encodeConfig({ unit: 1000, speed: 3, instrument: 99 }), `${PREFIX};u=100;v=50;i=0`);
});

test('what is read is data, read strictly: a field that is not valid is dropped, the others are kept', () => {
  assert.deepEqual(decodeConfig(`${PREFIX};l=xx;p=2;s=cde9;u=41;v=501;i=7;f=r4;z=1;junk;=3;i=2`), { instrument: 2 });
  assert.deepEqual(decodeConfig(`${PREFIX};s=<script>;v=1e2;u=040`), { unit: 40 });
  assert.equal(decodeConfig(`${PREFIX};s=cde9`), null);
});

test('a text that is not one of ours is not read, whatever it says', () => {
  for (const text of ['T3C1;l=fr', 'T3L1;s=30;l=fr', 'T3D1;f=3', 't3m1;l=fr', 'hello', 'T3M2;l=fr', ';l=fr', '', null, undefined, 42, {}, PREFIX]) assert.equal(decodeConfig(text), null, String(text));
  assert.equal(decodeConfig(`${PREFIX};l=fr;x=${'a'.repeat(MAX_TEXT)}`), null);
});

test('the biggest configuration fits the limit', () => {
  const big = encodeConfig({ lang: 'en', showName: true, score: Array.from({ length: SCORE_MAX }, () => ({ n: 5, d: 4 })), unit: 100, speed: 500, instrument: 6, floor: Array.from({ length: STRIPES_MAX }, () => ({ c: 'w', mm: 400 })) });
  assert.ok(big.length <= MAX_TEXT, String(big.length));
  assert.equal(decodeConfig(big).floor.length, STRIPES_MAX);
});

test('a configuration read is set up in the page: the score, the strip, the settings, and the robot is told', () => {
  const store = new Telemetry({ score: parseScore('aaa'), floor: parseStripes('b40') });
  const change = applyConfig(store, decodeConfig(`${PREFIX};s=cd2;u=50;v=150;i=3`));
  assert.equal(scoreText(store.s.score), 'cd2');
  assert.equal(store.s.floor, null, 'a code with a score and no floor puts the floor back to the score');
  assert.deepEqual([store.s.unit, store.s.speed, store.s.instrument], [50, 150, 3]);
  assert.deepEqual(change, { speed: 150, instrument: 3 });
  assert.deepEqual(applyConfig(store, decodeConfig(`${PREFIX};s=c;f=r40y40`)), {});
  assert.equal(store.s.floor.length, 2);
  store.undo();
  assert.equal(scoreText(store.s.score), 'cd2', 'the score that was there can be brought back');
});

test('nothing is set up while the robot reads, or from something that is not a configuration', () => {
  const store = new Telemetry({ score: parseScore('aaa') });
  store.s.state = 'drive';
  assert.equal(applyConfig(store, decodeConfig(`${PREFIX};s=c`)), null);
  store.s.state = 'idle';
  assert.equal(applyConfig(store, null), null);
  assert.equal(scoreText(store.s.score), 'aaa');
});

test('the links to the application: the plain address, and the one that opens Bluefy on an iPad', () => {
  assert.equal(APP_LINKS.web, APP_URL);
  assert.match(APP_URL, /^https:\/\/.*thymio3-music\/$/);
  assert.equal(APP_LINKS.ios, `bluefy://open?url=${encodeURIComponent(APP_URL)}`);
  assert.deepEqual(Object.keys(APP_LINKS).sort(), ['ios', 'web'], 'two codes: no intent:// one for Chrome, a Samsung camera does not open it');
  for (const link of Object.values(APP_LINKS)) assert.equal(decodeConfig(link), null, 'a link is not a configuration');
});

test('the setting "show the pseudonym" travels in the code, the pseudonym does not', () => {
  assert.equal(decodeConfig(encodeConfig({ showName: true })).showName, true);
  assert.ok(!/NeonFalcon/.test(encodeConfig({ ...full, name: 'NeonFalcon42' })));
});
