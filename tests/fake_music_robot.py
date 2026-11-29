"""A virtual Thymio 3 for running src/py/musician_mode.py off the robot.

It stands in for the `thymio` and `time` modules of MicroPython, with a virtual clock (sleep_ms advances time instead of waiting)
and the same small world as src/sim/physics.js (its twin): the robot only goes straight along a strip of colours, x in mm, 0 where
the first colour begins; the colour sensor is at x, the two ground sensors a little ahead.

The mode runs in whole ticks of 20 ms; the physics moves in steps of 2 ms between them. The test says what the buttons and the
colour sensor read at the start of each tick (`on_tick`), and reads what the mode did (the "@@" lines with their time, the sounds,
the LEDs, the place).
"""
import types

K = 150.0 / (300 * (9000000 / 5000000 - 0.115))     # mm/s per speed unit (the factory "15 cm" calibration)
GROUND_AHEAD = 27
TAIL = 50
BAR = 40
LEAD = 60
GROUND_IR = {"r": 700, "y": 800, "g": 800, "c": 500, "b": 450, "p": 500, "w": 950, "k": 60, "?": 600}
# what the colour sensor reads over each colour (hue 0..360, saturation 0..100, value 0..100)
HSV = {"r": (3, 90, 70), "y": (20, 90, 70), "g": (55, 90, 70), "c": (150, 90, 70), "b": (235, 90, 70),
       "p": (300, 90, 70), "w": (0, 5, 90), "k": (0, 30, 10), "?": (0, 5, 55)}


class StopSim(Exception):
    pass


class VirtualRobot:
    def __init__(self, floor=(), x=-LEAD / 2, no_color_sensor=False):
        self.t_us = 0
        self.tick = 0                      # the tick the mode is in (0 = the first)
        self.floor = [tuple(s) for s in floor]      # (colour letter, mm)
        self.x = x
        self.vl = 0
        self.vr = 0
        self.forced = None                 # a colour under the robot, whatever the floor
        self.busy = 0                      # this many sounds refuse to start
        self.no_color_sensor = no_color_sensor
        # inputs the test drives
        self.buttons = [0, 0, 0, 0, 0]     # BACKWARD, LEFT, CENTER, FORWARD, RIGHT
        self.on_tick = None                # callable(robot): sets the inputs of the tick that is about to run
        self.max_ticks = None
        # outputs the test reads
        self.lines = []                    # (t_ms, text) of every "@@" line the mode printed
        self.sounds = []                   # [t_ms, "stop"] | [t_ms, "tone", freq] | [t_ms, "onboard", id]
        self.rgb = [(0, 0, 0)] * 4
        self.lego_f = [0] * 8
        self.lego_b = [0] * 8
        self.behaviors_enabled = True
        self.speed_log = []                # (t_ms, vl, vr) at every set_speed
        self.print_buffer = ""

    def now_ms(self):
        return self.t_us // 1000

    def colour_at(self, x):
        if x < 0:
            return "w"
        end = 0
        for c, mm in self.floor:
            end += mm
            if x < end:
                return c
        if x < end + TAIL:
            return "w"
        if x < end + TAIL + BAR:
            return "k"
        return "w"

    def colour(self):
        return self.forced if self.forced is not None else self.colour_at(self.x)

    def ground(self):
        return GROUND_IR[self.forced if self.forced is not None else self.colour_at(self.x + GROUND_AHEAD)]

    def inject(self, frame):
        """What the Bluetooth command does: the four body LEDs are given twelve 4-bit values."""
        self.rgb = [tuple(frame[3 * i:3 * i + 3]) for i in range(4)]

    def step(self, dt_us=2000):
        self.t_us += dt_us
        self.x += ((self.vl + self.vr) / 2) * K * (dt_us / 1000 / 1000)

    def advance_ms(self, ms):
        for _ in range(int(round(ms * 1000 / 2000))):
            self.step(2000)


def make_modules(robot):
    """Build fake `thymio` and `time` modules bound to a VirtualRobot."""

    class Behaviors:
        def disable_behaviors(self):
            robot.behaviors_enabled = False

        def enable_behaviors(self):
            robot.behaviors_enabled = True

        def enable_leds_proximity(self): pass

    class Motors:
        def set_speed(self, l, r):
            if not isinstance(l, int) or not isinstance(r, int):
                raise TypeError("speeds must be int")
            if abs(l) > 1000 or abs(r) > 1000:
                raise ValueError("speed out of range")
            robot.vl, robot.vr = l, r
            robot.speed_log.append((robot.now_ms(), l, r))

        def get_distance_calibration(self):
            return [9000000, 9000000]

    class Buttons:
        def get_status(self):
            return list(robot.buttons)

    class Sound:
        def _start(self, *what):
            if robot.busy > 0:
                robot.busy -= 1
                raise RuntimeError("Cannot play")
            robot.sounds.append([robot.now_ms()] + list(what))

        def stop(self):
            robot.sounds.append([robot.now_ms(), "stop"])

        def play_tone(self, freq, duration):
            if duration != 0:
                raise ValueError("the mode holds its tones")
            self._start("tone", freq)

        def play_onboard(self, i):
            if not 0 <= i <= 55:
                raise ValueError("no such sound")
            self._start("onboard", i)

    class ColorSensor:
        def get_hsv(self):
            return HSV[robot.colour()]

    class Rgb:
        def __init__(self, i): self.i = i
        def set_intensity(self, r, g, b):
            if not all(isinstance(v, int) and 0 <= v <= 16 for v in (r, g, b)):
                raise ValueError("RGB out of range %r" % ((r, g, b),))
            robot.rgb[self.i] = (r, g, b)
        def get_intensity_red(self): return robot.rgb[self.i][0]
        def get_intensity_green(self): return robot.rgb[self.i][1]
        def get_intensity_blue(self): return robot.rgb[self.i][2]

    class Led:
        def __init__(self, bank, i): self.bank, self.i = bank, i
        def intensity(self, v):
            if not isinstance(v, int) or not 0 <= v <= 16:
                raise ValueError("LED out of range %r" % (v,))
            self.bank[self.i] = v

    class Ground:
        def __init__(self, i): self.i = i
        def value(self): return robot.ground()

    th = types.ModuleType("thymio")
    th.BEHAVIORS = Behaviors
    th.MOTORS = Motors
    th.BUTTONS = Buttons
    th.SOUND = Sound
    if not robot.no_color_sensor:
        th.COLOR_SENSOR = ColorSensor      # (a firmware without one: the mode must still run)
    th.LEDS_RGB = Rgb
    th.LEDS_LEGO_FRONT = lambda i: Led(robot.lego_f, i)
    th.LEDS_LEGO_BACK = lambda i: Led(robot.lego_b, i)
    th.GROUND = Ground
    th.get_battery_voltage = lambda: 3900

    tm = types.ModuleType("time")
    tm.ticks_ms = lambda: robot.t_us // 1000
    tm.ticks_diff = lambda a, b: a - b

    def sleep_ms(n):
        robot.advance_ms(n)
        robot.tick += 1
        if robot.max_ticks is not None and robot.tick >= robot.max_ticks:
            raise StopSim()
        if robot.on_tick:
            robot.on_tick(robot)

    tm.sleep_ms = sleep_ms
    return th, tm


def load(source, robot, extra=""):
    """Run the mode's source (plus `extra`, e.g. a final run(...)) on the virtual robot until max_ticks."""
    import sys
    thymio_mod, time_mod = make_modules(robot)

    def fake_print(*args, **kw):
        text = "".join(str(a) for a in args)
        robot.print_buffer += text
        while "\x1e" in robot.print_buffer:
            line, robot.print_buffer = robot.print_buffer.split("\x1e", 1)
            robot.lines.append((robot.now_ms(), line.strip()))

    saved = {k: sys.modules.get(k) for k in ("thymio", "time")}
    sys.modules["thymio"], sys.modules["time"] = thymio_mod, time_mod
    ns = {"print": fake_print, "__name__": "musician_mode"}
    if robot.on_tick:
        robot.on_tick(robot)                # the inputs of the first tick
    try:
        exec(compile(source + extra, "musician_mode.py", "exec"), ns)
    except StopSim:
        pass
    finally:
        for k, v in saved.items():
            if v is None:
                sys.modules.pop(k, None)
            else:
                sys.modules[k] = v
    return ns
