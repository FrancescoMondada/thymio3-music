import test from 'node:test';
import assert from 'node:assert/strict';
import { I18N, LANGS, detectLang, fmt } from '../src/i18n.js';
import { NOTES, INSTRUMENTS, COLOUR_CODES } from '../src/spec.js';
import { EXAMPLES } from '../src/score.js';

const leaves = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? leaves(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
const words = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('four languages are offered, in this order, each under its own name', () => {
  assert.deepEqual(LANGS.map((l) => l.id), ['it', 'fr', 'de', 'en']);
  assert.deepEqual(LANGS.map((l) => l.label), ['Italiano', 'Français', 'Deutsch', 'English']);
  for (const l of LANGS) assert.ok(I18N[l.id], l.id);
});

test('every language has the same keys and the same {words} to fill in as French', () => {
  const fr = Object.fromEntries(leaves(I18N.fr));
  for (const { id } of LANGS) {
    const dict = Object.fromEntries(leaves(I18N[id]));
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(fr).sort(), `${id}: same keys`);
    for (const [key, text] of Object.entries(dict)) {
      assert.ok(String(text).trim() !== '', `${id}.${key} is empty`);
      assert.equal(words(text), words(fr[key]), `${id}.${key}: {words}`);
    }
  }
});

test('the lists have the same length in every language, and every figure and colour has a name', () => {
  for (const { id } of LANGS) {
    const t = I18N[id];
    assert.equal(t.help.steps.length, I18N.fr.help.steps.length, id);
    assert.equal(t.diag.shortcuts.length, I18N.fr.diag.shortcuts.length, id);
    for (const n of NOTES) assert.ok(t.notes[`n${n.n}`], `${id}: note ${n.n}`);
    for (const i of INSTRUMENTS) assert.ok(t.instruments[i.key], `${id}: instrument ${i.key}`);
    for (const x of EXAMPLES) assert.ok(t.examples[x.id], `${id}: example ${x.id}`);
    for (const c of [...COLOUR_CODES, '?']) assert.ok(t.colours[c], `${id}: colour ${c}`);
    for (const s of ['idle', 'sending', 'drive', 'hand', 'edge', 'offline']) assert.ok(t.robot.state[s], `${id}: state ${s}`);
  }
});

test('the language of the browser is used when it is one of the four, French otherwise', () => {
  const nav = (language) => { Object.defineProperty(globalThis, 'navigator', { value: { language }, configurable: true }); return detectLang(); };
  assert.equal(nav('it-CH'), 'it');
  assert.equal(nav('de-AT'), 'de');
  assert.equal(nav('en-GB'), 'en');
  assert.equal(nav('fr-FR'), 'fr');
  assert.equal(nav('es-ES'), 'fr');
});

test('fmt fills the words in and leaves unknown ones alone', () => {
  assert.equal(fmt('Place {i} : {n} temps', { i: 2, n: 4 }), 'Place 2 : 4 temps');
  assert.equal(fmt('{a} {b}', { a: 1 }), '1 {b}');
});

test('the colours are named as they are printed: an orange, a light green and a dark green, not the robot\'s yellow, green and cyan', () => {
  assert.deepEqual([I18N.fr.colours.y, I18N.fr.colours.g, I18N.fr.colours.c], ['orange', 'vert clair', 'vert foncé']);
  assert.deepEqual([I18N.en.colours.y, I18N.en.colours.g, I18N.en.colours.c], ['orange', 'light green', 'dark green']);
});

// Every word the components ask for is there: a key that is missing would leave a hole on the screen.
test('every t.x.y written in the components exists', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = new URL('../src/components/', import.meta.url);
  const sources = [readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8'), ...readdirSync(dir).map((f) => readFileSync(new URL(f, dir), 'utf8'))];
  const used = new Set(sources.flatMap((s) => [...s.matchAll(/(?<![\w.])t\.([a-z]+)\.([A-Za-z0-9]+)/g)].map((m) => `${m[1]}.${m[2]}`)));
  assert.ok(used.size > 60, String(used.size));
  for (const key of used) {
    const [a, b] = key.split('.');
    assert.ok(I18N.fr[a]?.[b] !== undefined, `t.${key}`);
  }
});
