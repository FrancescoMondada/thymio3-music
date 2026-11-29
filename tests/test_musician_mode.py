"""Tests of src/py/musician_mode.py on a virtual robot.

    python3 -I tests/test_musician_mode.py                              (from the project root)
    python3 -I tests/test_musician_mode.py --golden tests/golden-music.json

--golden writes the inputs of a few scenarios (a tune read on the floor, the seven instruments, the buttons, the page's messages, sounds
that refuse to start) and what the Python mode did with them; tests/musician.test.js compares the JavaScript twin of the mode
(src/sim/musician-mode.js) against it.
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from fake_music_robot import VirtualRobot, load, K  # noqa: E402

SOURCE = open(os.path.join(HERE, "..", "src", "py", "musician_mode.py")).read()

KEY_COMMAND, KEY_INSTRUMENT, KEY_SPEED = 0, 1, 2
CMD_DRIVE, CMD_HAND, CMD_STOP, CMD_QUIT, CMD_REPORT = 1, 2, 3, 4, 5
BACKWARD, LEFT, CENTER, FORWARD, RIGHT = 0, 1, 2, 3, 4
IDLE, DRIVE, HAND = 0, 1, 2

# "Au clair de la lune" as the page lays it with beats of 40 mm (src/score.js: stripesFromScore)
TUNE = [("r", 25), ("w", 15), ("r", 25), ("w", 15), ("r", 40), ("y", 40), ("g", 80), ("y", 80), ("r", 40), ("g", 40), ("y", 25), ("w", 15), ("y", 40), ("r", 160)]


# ---- the page's messages (the same encoding as src/protocol.js: encodeMessage) ---------------------------------------
def frame_sum(n):
    t = 5
    for i in range(11):
        t += (i + 1) * n[i]
    return t & 15


def encode_message(items, msg=1):
    stream = [len(items) >> 4, len(items) & 15]
    for key, value in items:
        v = value & 0xFFF
        stream += [key >> 4, key & 15, (v >> 8) & 15, (v >> 4) & 15, v & 15]
    count = max(1, -(-len(stream) // 8))
    frames = []
    for i in range(count):
        data = stream[i * 8:i * 8 + 8]
        data += [0] * (8 - len(data))
        frame = [msg & 15, 15, (8 if i == count - 1 else 0) | i] + data + [0]
        frame[11] = frame_sum(frame)
        frames.append(frame)
    return frames


# ---- a scenario: what the buttons, the sensor and the page say at each tick ---------------------------------------------
class Scenario:
    def __init__(self, name, speed=100, instrument=0, go=0, ticks=300, floor=()):
        self.name = name
        self.speed = speed
        self.instrument = instrument
        self.go = go
        self.ticks = ticks
        self.floor = list(floor)
        self.buttons = []                 # (tick, button): pressed for that tick only
        self.colours = []                 # (tick, letter or None): under the robot from that tick on (None: the floor)
        self.frames = []                  # (tick, 12 nibbles)
        self.busy = []                    # (tick, n): from that tick the next n sounds refuse to start

    def send(self, tick, items, msg):
        for k, frame in enumerate(encode_message(items, msg)):
            self.frames.append((tick + k, frame))
        return self


def run_scenario(sc, **options):
    robot = VirtualRobot(floor=sc.floor, **options)
    robot.max_ticks = sc.ticks
    buttons = dict(sc.buttons)
    frames = dict(sc.frames)
    colours = dict(sc.colours)
    busy = dict(sc.busy)
    robot.states = []                     # per tick: (x, left speed, rgb, lego front)

    def on_tick(r):
        t = r.tick
        r.states.append((r.x, r.vl, list(r.rgb), list(r.lego_f)))
        b = [0] * 5
        if t in buttons:
            b[buttons[t]] = 1
        r.buttons = b
        if t in colours:
            r.forced = colours[t]
        if t in busy:
            r.busy = busy[t]
        if t in frames:
            r.inject(frames[t])

    robot.on_tick = on_tick
    load(SOURCE, robot, "\nrun(%d, %d, %d)\n" % (sc.speed, sc.instrument, sc.go))
    return robot


def lines_of(robot, word):
    return [(t, text) for t, text in robot.lines if text.split(" ")[0] == "@@" + word]


def heard(robot):
    """The (reading, number, colour, onset) of every "@@p" line."""
    out = []
    for _, text in lines_of(robot, "p"):
        v = text.split(" ")
        out.append((int(v[1]), int(v[2]), v[3], int(v[4])))
    return out


def nline(text):
    v = text.split(" ")
    return {"ms": int(v[1]), "state": int(v[2]), "instr": int(v[3]), "speed": int(v[4]), "seen": v[5], "shown": v[6], "run": int(v[7]),
            "seq": int(v[8]), "onset": int(v[9]), "dist": int(v[10]), "edge": int(v[11])}


def played(robot):
    return [s for s in robot.sounds if s[1] != "stop"]


class Notes(unittest.TestCase):
    def test_each_colour_plays_its_note_with_the_firmware_frequencies(self):
        sc = Scenario("notes", go=HAND, ticks=200)
        sc.colours = [(i * 20, c) for i, c in enumerate("rygcbp")]
        r = run_scenario(sc)
        self.assertEqual([s[2] for s in played(r)], [261, 293, 329, 349, 392, 440])
        self.assertEqual([h[2] for h in heard(r)], list("rygcbp"))

    def test_each_instrument_has_its_six_onboard_sounds(self):
        first = {1: 37, 2: 19, 3: 31, 4: 25, 5: 43, 6: 13}          # piano, flute, orchestra, guitar, violin, balafon
        for instrument, base in first.items():
            sc = Scenario("i", instrument=instrument, go=HAND, ticks=200)
            sc.colours = [(i * 20, c) for i, c in enumerate("rygcbp")]
            self.assertEqual([s[2] for s in played(run_scenario(sc))], [base + n for n in range(6)], instrument)

    def test_a_colour_counts_after_200_ms(self):
        sc = Scenario("late", go=HAND, ticks=40)
        sc.colours = [(0, "w"), (20, "r")]
        r = run_scenario(sc)
        times = [s[0] for s in played(r)]
        self.assertEqual(times, [(20 + 10) * 20])

    def test_a_glimpse_of_a_colour_is_not_heard(self):
        sc = Scenario("glimpse", go=HAND, ticks=100)
        sc.colours = [(0, "r"), (30, "g"), (39, "r")]
        r = run_scenario(sc)
        self.assertEqual([h[2] for h in heard(r)], ["r"])

    def test_the_same_colour_is_played_again_only_after_another_has_been_heard(self):
        sc = Scenario("again", go=HAND, ticks=120)
        sc.colours = [(0, "r"), (20, "w"), (40, "r"), (60, "k"), (80, "r"), (100, "?")]
        r = run_scenario(sc)
        self.assertEqual([h[2] for h in heard(r)], ["r", "w", "r", "-", "r", "-"])
        self.assertEqual(len(played(r)), 3)

    def test_white_black_and_nothing_are_silent(self):
        sc = Scenario("quiet", go=HAND, ticks=80)
        sc.colours = [(0, "w"), (20, "k"), (40, "?")]
        self.assertEqual(played(run_scenario(sc)), [])

    def test_a_sound_that_refuses_to_start_is_tried_again_and_said_once(self):
        sc = Scenario("busy", instrument=1, go=HAND, ticks=60)
        sc.colours = [(0, "g")]
        sc.busy = [(0, 3)]
        r = run_scenario(sc)
        self.assertEqual([s[2] for s in played(r)], [39])
        self.assertEqual(played(r)[0][0], (10 + 3) * 20)
        self.assertEqual([h[:3] for h in heard(r)], [(1, 1, "g")])

    def test_the_thresholds_are_the_firmware_ones(self):
        ns = load(SOURCE, VirtualRobot(), "")
        f = ns["ground_color"]
        for hue, want in ((0, "r"), (10, "r"), (11, "y"), (30, "y"), (31, "g"), (80, "g"), (81, "c"), (210, "c"), (211, "b"), (260, "b"), (261, "p"), (350, "p"), (351, "r")):
            self.assertEqual(f(hue, 50, 60), want, hue)
        self.assertEqual(f(100, 5, 80), "w")
        self.assertEqual(f(100, 5, 40), "?")
        self.assertEqual(f(100, 50, 20), "k")

    def test_a_firmware_without_the_colour_sensor_still_runs(self):
        sc = Scenario("none", go=HAND, ticks=40)
        r = run_scenario(sc, no_color_sensor=True)
        self.assertEqual(played(r), [])
        self.assertEqual(nline(lines_of(r, "n")[-1][1])["seen"], "?")


class Driving(unittest.TestCase):
    def test_at_rest_nothing_moves_and_nothing_sounds(self):
        sc = Scenario("rest", go=IDLE, ticks=100)
        sc.colours = [(0, "r")]
        r = run_scenario(sc)
        self.assertEqual(played(r), [])
        self.assertTrue(all(s[1] == 0 for s in r.states))

    def test_by_hand_sounds_but_no_wheels(self):
        sc = Scenario("hand", go=HAND, ticks=100)
        sc.colours = [(0, "b")]
        r = run_scenario(sc)
        self.assertEqual(len(played(r)), 1)
        self.assertTrue(all(s[1] == 0 for s in r.states))

    def test_rolling_over_a_tune_hears_it_and_stops_on_the_black(self):
        r = run_scenario(Scenario("tune", go=DRIVE, ticks=1300, floor=TUNE))
        notes = [h[2] for h in heard(r) if h[2] in "rygcbp"]
        self.assertEqual(notes, list("rrrygyrgyyr"))
        last = nline(lines_of(r, "n")[-1][1])
        self.assertEqual(last["edge"], 1)
        self.assertEqual(r.vl, 0)
        end = sum(mm for _, mm in TUNE)
        self.assertEqual(r.colour(), "w", "the colour sensor stops on the white after the last stripe")
        self.assertTrue(end < r.x < end + 50)

    def test_the_distance_between_two_onsets_is_the_length_of_the_stripe(self):
        for speed in (50, 100, 150):
            r = run_scenario(Scenario("lengths", speed=speed, go=DRIVE, ticks=int(1300 * 100 / speed), floor=TUNE))
            said = heard(r)
            self.assertEqual(said[0][2], "w", "the white where the robot starts")
            marks = [h[3] * K / 1000 for h in said[1:]]
            lengths = [b - a for a, b in zip(marks, marks[1:])]
            for want, got in zip([mm for _, mm in TUNE], lengths):
                self.assertAlmostEqual(got, want, delta=1.0 + speed * K * 0.021, msg=(speed, lengths))

    def test_the_edge_stops_the_wheels_and_they_start_again(self):
        sc = Scenario("edge", go=DRIVE, ticks=120)
        sc.colours = [(0, "w"), (40, "k"), (80, "w")]
        r = run_scenario(sc)
        self.assertEqual(r.states[30][1], 100)
        self.assertEqual(r.states[60][1], 0)
        self.assertEqual(r.states[110][1], 100)
        self.assertEqual({nline(t)["edge"] for _, t in lines_of(r, "n")}, {0, 1})

    def test_a_new_reading_counts_from_the_start(self):
        sc = Scenario("twice", go=0, ticks=200)
        sc.colours = [(0, "r")]
        sc.send(10, [(KEY_COMMAND, CMD_HAND)], 1).send(60, [(KEY_COMMAND, CMD_STOP)], 2).send(100, [(KEY_COMMAND, CMD_DRIVE)], 3)
        r = run_scenario(sc)
        self.assertEqual([h[:2] for h in heard(r)], [(1, 1), (2, 1)])


class Buttons(unittest.TestCase):
    def test_forward_and_backward_change_the_speed_by_25_between_50_and_500(self):
        sc = Scenario("speed", speed=100, ticks=200)
        sc.buttons = [(5, BACKWARD), (8, BACKWARD), (11, BACKWARD), (14, FORWARD)]
        r = run_scenario(sc)
        self.assertEqual([t for _, t in lines_of(r, "speed")][1:4], ["@@speed 75", "@@speed 50", "@@speed 75"])
        sc = Scenario("top", speed=475, ticks=40)
        sc.buttons = [(5, FORWARD), (8, FORWARD)]
        self.assertEqual([t for _, t in lines_of(run_scenario(sc), "speed")], ["@@speed 475", "@@speed 500"])

    def test_left_and_right_go_round_the_seven_instruments_and_the_lego_led_says_which(self):
        sc = Scenario("instr", ticks=40)
        sc.buttons = [(5, LEFT), (10, RIGHT), (15, RIGHT)]
        r = run_scenario(sc)
        self.assertEqual([t for _, t in lines_of(r, "instr")], ["@@instr 0", "@@instr 6", "@@instr 0", "@@instr 1"])
        self.assertEqual(r.states[8][3], [0, 16, 0, 0, 0, 0, 0, 0])             # balafon
        self.assertEqual(r.states[30][3], [0, 0, 0, 0, 0, 0, 16, 0])            # piano

    def test_the_centre_button_leaves_and_gives_the_robot_back(self):
        sc = Scenario("quit", go=DRIVE, ticks=500)
        sc.colours = [(0, "r")]
        sc.buttons = [(50, CENTER)]
        r = run_scenario(sc)
        self.assertEqual([t for _, t in r.lines][-2:], ["@@exit", "@@bye"])
        self.assertTrue(r.behaviors_enabled)
        self.assertEqual((r.vl, r.vr), (0, 0))
        self.assertEqual(r.rgb, [(0, 0, 0)] * 4)
        self.assertEqual(r.lego_f, [0] * 8)
        self.assertEqual(r.sounds[-1][1], "stop")


class Lights(unittest.TestCase):
    def test_at_rest_the_rainbow_of_the_menu(self):
        r = run_scenario(Scenario("rainbow", ticks=20))
        self.assertEqual(r.states[10][2], [(0, 0, 16), (0, 16, 0), (16, 0, 0), (16, 16, 0)])

    def test_the_body_shows_what_is_heard(self):
        sc = Scenario("body", go=HAND, ticks=100)
        sc.colours = [(0, "y"), (20, "w"), (40, "k"), (60, "p")]
        r = run_scenario(sc)
        self.assertEqual(r.states[15][2], [(16, 16, 0)] * 4)
        self.assertEqual(r.states[35][2], [(16, 16, 16)] * 4)
        self.assertEqual(r.states[55][2], [(0, 0, 0)] * 4)
        self.assertEqual(r.states[75][2], [(16, 0, 16)] * 4)

    def test_the_mode_never_looks_like_a_message(self):
        sc = Scenario("mark", go=HAND, ticks=160)
        sc.colours = [(i * 20, c) for i, c in enumerate("rygcbpwk")]
        r = run_scenario(sc)
        self.assertTrue(all(s[2][0][1] != 15 for s in r.states if s[2]))


class Messages(unittest.TestCase):
    def test_the_page_chooses_the_instrument_and_the_speed_and_starts_and_stops(self):
        sc = Scenario("page", ticks=200, floor=[("w", 400)])
        sc.send(10, [(KEY_INSTRUMENT, 4), (KEY_SPEED, 200), (KEY_COMMAND, CMD_DRIVE)], 1).send(100, [(KEY_COMMAND, CMD_STOP)], 2)
        r = run_scenario(sc)
        words = [t for _, t in r.lines if not t.startswith("@@n")]
        for want in ("@@instr 4", "@@speed 200", "@@state drive", "@@ack 1", "@@state idle", "@@ack 2"):
            self.assertIn(want, words)
        self.assertEqual(r.states[60][1], 200)
        self.assertEqual(r.states[150][1], 0)

    def test_a_frame_that_is_wrong_is_ignored(self):
        sc = Scenario("bad", ticks=60)
        bad = list(encode_message([(KEY_SPEED, 300)], 3)[0])
        bad[5] = (bad[5] + 1) & 15
        sc.frames = [(10, bad)]
        r = run_scenario(sc)
        self.assertEqual(lines_of(r, "ack"), [])
        self.assertEqual(len(lines_of(r, "speed")), 1)

    def test_values_out_of_range_are_brought_back_or_ignored(self):
        sc = Scenario("range", ticks=80)
        sc.send(10, [(KEY_SPEED, 2000), (KEY_INSTRUMENT, 9)], 1).send(30, [(KEY_SPEED, -4)], 2)
        r = run_scenario(sc)
        said = [t for _, t in lines_of(r, "speed")]                 # (said again after each message: once each is enough)
        self.assertEqual([t for i, t in enumerate(said) if i == 0 or t != said[i - 1]], ["@@speed 100", "@@speed 500", "@@speed 50"])
        self.assertEqual({t for _, t in lines_of(r, "instr")}, {"@@instr 0"})

    def test_quit_from_the_page(self):
        sc = Scenario("quit", ticks=100)
        sc.send(10, [(KEY_COMMAND, CMD_QUIT)], 1)
        r = run_scenario(sc)
        self.assertEqual([t for _, t in r.lines][-1], "@@bye")
        self.assertLess(r.tick, 20)


class Telemetry(unittest.TestCase):
    def test_the_first_words_and_the_line_every_100_ms(self):
        r = run_scenario(Scenario("n", go=DRIVE, ticks=60))
        self.assertEqual([t for _, t in r.lines][:3], ["@@hello 1", "@@cal 9000000 9000000", "@@bat 3900"])
        n = [nline(t) for _, t in lines_of(r, "n")]
        self.assertEqual([b["ms"] - a["ms"] for a, b in zip(n, n[1:])], [100] * (len(n) - 1))
        self.assertEqual(n[-1]["state"], 1)
        self.assertTrue(all(len(t) <= 99 for _, t in r.lines))

    def test_the_settings_are_said_again_every_3_seconds(self):
        r = run_scenario(Scenario("beat", ticks=320))
        self.assertGreaterEqual(len(lines_of(r, "speed")), 3)


def golden(path):
    scenarios = [Scenario("tune", go=DRIVE, ticks=1300, floor=TUNE), Scenario("tune-fast-violin", speed=175, instrument=5, go=DRIVE, ticks=700, floor=TUNE)]
    for instrument in range(7):
        sc = Scenario("instrument-%d" % instrument, instrument=instrument, go=HAND, ticks=200)
        sc.colours = [(i * 20, c) for i, c in enumerate("rygcbpwk?r")]
        scenarios.append(sc)
    sc = Scenario("buttons", speed=450, ticks=200, go=0)
    sc.buttons = [(5, RIGHT), (8, LEFT), (11, LEFT), (14, FORWARD), (17, FORWARD), (20, FORWARD), (23, BACKWARD), (150, CENTER)]
    sc.colours = [(0, "r")]
    scenarios.append(sc)
    sc = Scenario("page-messages", ticks=900, floor=TUNE)
    sc.send(5, [(KEY_COMMAND, CMD_REPORT)], 1).send(20, [(KEY_INSTRUMENT, 3), (KEY_SPEED, 200), (KEY_COMMAND, CMD_DRIVE)], 2)
    sc.send(200, [(KEY_SPEED, 75)], 3).send(300, [(KEY_COMMAND, CMD_HAND)], 4).send(360, [(KEY_COMMAND, CMD_DRIVE)], 5).send(361, [(KEY_COMMAND, CMD_DRIVE)], 6)
    sc.send(600, [(KEY_COMMAND, CMD_STOP)], 7).send(700, [(KEY_COMMAND, CMD_STOP)], 8).send(800, [(KEY_COMMAND, CMD_QUIT)], 9)
    bad = list(encode_message([(KEY_SPEED, 300)], 10)[0])
    bad[4] = (bad[4] + 3) & 15
    sc.frames.append((100, bad))
    scenarios.append(sc)
    sc = Scenario("busy", instrument=2, go=HAND, ticks=160)
    sc.colours = [(0, "r"), (30, "g"), (60, "w"), (90, "p"), (92, "k")]
    sc.busy = [(0, 2), (30, 5), (90, 100)]
    scenarios.append(sc)
    out = {"frames": [], "scenarios": []}
    for items, msg in (([(KEY_SPEED, 125)], 1), ([(KEY_INSTRUMENT, 6), (KEY_SPEED, 500), (KEY_COMMAND, CMD_DRIVE)], 15), ([(KEY_COMMAND, CMD_STOP)], 7)):
        out["frames"].append({"items": items, "msg": msg, "frames": encode_message(items, msg)})
    for sc in scenarios:
        r = run_scenario(sc)
        out["scenarios"].append({
            "name": sc.name, "speed": sc.speed, "instrument": sc.instrument, "go": sc.go, "ticks": sc.ticks, "floor": sc.floor,
            "buttons": sc.buttons, "colours": sc.colours, "frames": sc.frames, "busy": sc.busy,
            "lines": [[t, text] for t, text in r.lines if text != "@@bye"],
            "sounds": r.sounds, "x": round(r.x, 6),
        })
    with open(path, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    print("wrote", path, os.path.getsize(path), "bytes")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--golden":
        golden(sys.argv[2])
    else:
        unittest.main(argv=[sys.argv[0]] + sys.argv[1:], verbosity=1)
