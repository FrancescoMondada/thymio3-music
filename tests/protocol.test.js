import test from 'node:test';
import assert from 'node:assert/strict';
import { LineAssembler, parseRobotLine, encodeMessage, itemsFor, liveActuator, liveNibbles, isFrame, KEY, CMD, MAX_ITEMS } from '../src/protocol.js';

test('lines are rebuilt from pieces cut anywhere, ended by a newline or a record separator', () => {
  const a = new LineAssembler();
  assert.deepEqual(a.push('@@hel'), []);
  assert.deepEqual(a.push('lo 1   \x1e@@bat 39'), ['@@hello 1   ']);
  assert.deepEqual(a.push('00\r\n  File "x"\n'), ['@@bat 3900', '  File "x"']);
});

test('every line of the mode is understood', () => {
  assert.deepEqual(parseRobotLine('@@hello 1'), { type: 'hello', version: 1 });
  assert.deepEqual(parseRobotLine('@@bat 3900'), { type: 'battery', volts: 3.9 });
  assert.deepEqual(parseRobotLine('@@cal 8142712 8100000'), { type: 'cal', fw: 8142712, bw: 8100000 });
  assert.deepEqual(parseRobotLine('@@state drive'), { type: 'state', state: 'drive' });
  assert.deepEqual(parseRobotLine('@@n 1200 1 3 125 r r 2 4 5000 6000 0'), { type: 'n', ms: 1200, state: 'drive', instrument: 3, speed: 125, seen: 'r', shown: 'r', run: 2, seq: 4, onset: 5000, dist: 6000, edge: false });
  assert.equal(parseRobotLine('@@n 1200 2 0 100 ? - 1 0 0 0 1').edge, true);
  assert.deepEqual(parseRobotLine('@@p 2 4 y 5000'), { type: 'p', run: 2, seq: 4, shown: 'y', onset: 5000 });
  assert.deepEqual(parseRobotLine('@@instr 6'), { type: 'instr', instrument: 6 });
  assert.deepEqual(parseRobotLine('@@speed 500'), { type: 'speed', speed: 500 });
  assert.deepEqual(parseRobotLine('@@ack 7'), { type: 'ack', msg: 7 });
  assert.deepEqual(parseRobotLine('@@exit'), { type: 'exit' });
  assert.deepEqual(parseRobotLine('@@bye'), { type: 'bye' });
  assert.equal(parseRobotLine('RuntimeError: Cannot play').type, 'error');
});

test('a line that is cut or wrong is dropped', () => {
  for (const line of [
    'hello', '@@', '@@what 3', '@@state fly', '@@n 1200 1 3 125 r r 2 4 5000 6000', '@@n 1200 7 3 125 r r 2 4 5000 6000 0', '@@n 1200 1 9 125 r r 2 4 5000 6000 0',
    '@@n 1200 1 3 5 r r 2 4 5000 6000 0', '@@n 1200 1 3 125 z r 2 4 5000 6000 0', '@@n 1200 1 3 125 r k 2 4 5000 6000 0', '@@p 2 4 z 5000', '@@p 2 4 y', '@@instr 7', '@@speed 20',
  ]) assert.equal(parseRobotLine(line), null, line);
});

test('a message: the instrument and the speed before the command, in one message of at most two frames', () => {
  assert.deepEqual(itemsFor({ command: CMD.DRIVE, speed: 900, instrument: 2 }), [[[KEY.INSTRUMENT, 2], [KEY.SPEED, 500], [KEY.COMMAND, CMD.DRIVE]]]);
  assert.deepEqual(itemsFor({}), []);
  const frames = encodeMessage(itemsFor({ command: 1, speed: 100, instrument: 0 })[0], 3);
  assert.ok(frames.length <= 3 && frames.every(isFrame));
  assert.equal(encodeMessage(Array(MAX_ITEMS + 1).fill([0, 0])), null);
});

test('a frame in the Bluetooth command: the body LEDs, the wheels as they are, the instrument LED, no sound', () => {
  const [frame] = encodeMessage([[KEY.SPEED, 150]], 5);
  const a = liveActuator(frame, { motors: [100, 100], instrument: 2 });
  assert.deepEqual(liveNibbles(a), frame);
  assert.deepEqual([a.motorLeft, a.motorRight, a.sound], [100, 100, 0]);
  assert.deepEqual(a.frontLegoLEDs, [0, 0, 0, 0, 0, 15, 0, 0]);
});
