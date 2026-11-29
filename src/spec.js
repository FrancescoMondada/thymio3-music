// What the page knows about the musician mode of the Thymio 3 (main/musician.c) and about the strip of colours the robot reads.
// Pure constants and helpers, no import of the browser: Node can test them.

// ---- constants of the firmware (musician.c) --------------------------------------------------------------------
export const TICK_MS = 20;                      // the behaviours run at 50 Hz
export const INITIAL_SPEED = 50;                // INITIAL_SPEED: the speed of the mode with no tablet
export const MIN_SPEED = 50;
export const MAX_SPEED = 500;
export const SPEED_STEP = 25;                   // SPEED_INCREMENT: one press on forward / backward
export const NEW_COLOR_TICKS = 10;              // NEW_COLOR_THR: a colour is heard after 200 ms
export const EDGE_THRESHOLD = 180;              // GROUND_EDGE_THRESHOLD: under it (the edge of the table, black) the wheels stop
export const MAXB = 16;                         // MAX_BRIGHTNESS

export const DEFAULT_SPEED = 100;               // what the page proposes: twice the firmware's start, a livelier tune
export const clampSpeed = (v) => Math.max(MIN_SPEED, Math.min(MAX_SPEED, Math.round(Number(v) || DEFAULT_SPEED)));

// The six notes: the letter of the colour that plays each one (the class of the robot's colour sensor) and its frequency.
export const REST = -1;
export const NOTES = [
  { n: 0, letter: 'c', colour: 'r', freq: 261 },          // Do
  { n: 1, letter: 'd', colour: 'y', freq: 293 },          // Ré
  { n: 2, letter: 'e', colour: 'g', freq: 329 },          // Mi
  { n: 3, letter: 'f', colour: 'c', freq: 349 },          // Fa
  { n: 4, letter: 'g', colour: 'b', freq: 392 },          // Sol
  { n: 5, letter: 'a', colour: 'p', freq: 440 },          // La
];
export const noteOfColour = (c) => { const i = NOTES.findIndex((x) => x.colour === c); return i < 0 ? REST : i; };
export const colourOfNote = (n) => (n >= 0 && n < NOTES.length ? NOTES[n].colour : 'w');

// The instruments, in the order the left and right arrows go through them. `first` is the robot's onboard sound of its Do; the five
// other notes follow it. The first one is not a recorded sound but a tone the robot makes, which lasts as long as the colour.
export const INSTRUMENTS = [
  { id: 0, key: 'tone', first: 0 },
  { id: 1, key: 'piano', first: 37 },
  { id: 2, key: 'flute', first: 19 },
  { id: 3, key: 'orchestra', first: 31 },
  { id: 4, key: 'guitar', first: 25 },
  { id: 5, key: 'violin', first: 43 },
  { id: 6, key: 'balafon', first: 13 },
];
export const clampInstrument = (v) => { const i = Math.trunc(Number(v)); return i >= 0 && i < INSTRUMENTS.length ? i : 0; };
export const legoOfInstrument = (i) => 7 - i;           // the front Lego LED that is lit (Musician_update_leds)

export const STATES = ['idle', 'drive', 'hand'];

// ---- colours ------------------------------------------------------------------------------------------------
export const COLOUR_CODES = ['r', 'y', 'g', 'c', 'b', 'p', 'w', 'k'];
// What to PRINT (or what paper to take) so that the sensor names it so: the classes the firmware calls yellow, green and cyan are an
// orange, a light green and a dark green print (colour report of 2026-06-18, as in thymio3-cards).
export const PRINT_CSS = { r: '#ef4444', y: '#f59e0b', g: '#b7d82f', c: '#16923a', b: '#3b82f6', p: '#a855f7', w: '#ffffff', k: '#1f2937' };
// A colour of the ink that can be read on top of each of them.
export const ON_COLOUR = { r: '#fff', y: '#1b1200', g: '#17200a', c: '#fff', b: '#fff', p: '#fff', w: '#111', k: '#fff' };
// What the body LEDs of the robot show (the firmware's pure colours), as screen colours: not the same as the print for y, g and c.
export const LED_CSS = { r: '#ff2d2d', y: '#ffd500', g: '#2fe04c', c: '#17d6ea', b: '#3560ff', p: '#e83cf0', w: '#ffffff' };
export const MENU_LIGHTS = ['#3560ff', '#2fe04c', '#ff2d2d', '#ffd500'];      // front left, front right, back left, back right

// ---- the robot on the floor ---------------------------------------------------------------------------------
export const TICKS_PER_S = 5000000;             // the hardware timer of the "15 cm" calibration
export const FACTORY_15CM_TICKS = 9000000;      // DEFAULT_MOT15CM
export const TAU300_S = 0.115;                  // what the start-up and braking cost the 15 cm calibration, fitted on a real robot (thymio3-draw)
export const mmPerUnit = (dur15 = FACTORY_15CM_TICKS) => {
  const s = Number(dur15) / TICKS_PER_S;
  return s > 0.8 && s < 4 ? 150 / (300 * (s - TAU300_S)) : mmPerUnit(FACTORY_15CM_TICKS);       // mm/s per speed unit
};
export const GROUND_AHEAD_MM = 27;              // the ground sensors are this far ahead of the colour sensor

// ---- the strip of colours -----------------------------------------------------------------------------------
export const UNIT_MIN = 30;                     // length of one beat on the floor, mm
export const UNIT_MAX = 100;
export const UNIT_STEP = 5;
export const UNIT_DEFAULT = 40;
export const clampUnit = (v) => Math.max(UNIT_MIN, Math.min(UNIT_MAX, Math.round((Number(v) || UNIT_DEFAULT) / UNIT_STEP) * UNIT_STEP));
// The white that separates two notes of the same colour (the robot plays a colour again only after it has seen something else).
export const separatorMm = (unit) => Math.min(15, Math.round(unit * 0.4));
export const REST_FRACTION = 0.7;               // a silence shorter than this part of a beat is a separator, not a rest of the score
export const LEAD_MM = 60;                      // white before the first colour, where the robot starts
export const TAIL_MM = 50;                      // white after the last one: longer than the distance between the sensors
export const STOP_BAR_MM = 40;                  // black: the ground sensors see it and the robot stops
export const SAFE_MS = 300;                     // a stripe crossed faster than this may be missed (200 ms to be heard, and some margin)

export const BEATS = [1, 2, 3, 4];
export const SCORE_MAX = 64;                    // events of a score
export const STRIPES_MAX = 130;                 // stripes of a floor
export const STRIPE_MIN_MM = 5;
export const STRIPE_MAX_MM = 400;
