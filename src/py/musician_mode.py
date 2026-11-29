# Thymio 3 - the musician mode (rainbow lights, "Musician" in mode.c), in MicroPython.
#
# A port of main/musician.c of the Thymio 3 firmware, so that the robot behaves like the built-in mode, but can be told from a web page
# when to roll, and says what it hears.
#
# The robot rolls straight ahead and plays a note for the colour under it:
#   red Do, yellow Re, green Mi, cyan Fa, blue Sol, purple La; white and black (or none of them) are silent
#   (on paper: red, orange, light green, dark green, blue, violet - see the page)
# A colour counts after 200 ms, and it is played again only after another one has been heard.
#   forward, backward   faster, slower (50 to 500, by steps of 25)
#   left, right         the instrument before / after: tone, piano, flute, orchestra, guitar, violin, balafon (a front Lego LED says which)
#   centre              leaves the mode
# The wheels stop while a ground sensor sees the edge of the table (or black). The body lights show the colour heard.
#
# Differences with the firmware (voulues): the mode starts at rest (rainbow lights) and the page says "roll and read" (the firmware rolls as
# soon as it is entered), "read by hand" (sounds, wheels stopped) or "stop"; the speed and the instrument can also be chosen from the page;
# and the mode prints what it does.
#
# The page and the robot talk through stdout and the four body LEDs:
#   robot -> page  "@@word ..." lines, see say(). Every 100 ms: @@n ms state instrument speed seen shown run seq onset dist edge
#                  (ms since the mode started, state 0 at rest 1 rolling 2 by hand, instrument 0..6, speed, the colour seen, the colour heard
#                  or "-", the number of the reading, the number of the thing heard in it, the distance at which it began and the distance
#                  now (speed x ms added up, since the reading began), a ground sensor sees the edge);
#                  @@p run seq colour onset (something new is heard); @@state name; @@instr n; @@speed v; @@cal fw bw; @@ack n.
#   page -> robot  rx_poll() below.
import thymio
import time

# written by the page when the whole mode is sent instead of the module (see run())
SPEED = 100
INSTRUMENT = 0
GO = 0

# ---- constants of the firmware ---------------------------------------------
TICK_MS = 20            # the behaviors run at 50 Hz
MIN_SPEED = 50
MAX_SPEED = 500
SPEED_INCREMENT = 25
NEW_COLOR_THR = 10      # a colour counts after 200 ms
EDGE_THR = 180          # GROUND_EDGE_THRESHOLD
MAXB = 16               # MAX_BRIGHTNESS
NOTE_COLOURS = "rygcbp"
NOTE_FREQ = (261, 293, 329, 349, 392, 440)
SOUND_FIRST = (0, 37, 19, 31, 25, 43, 13)      # onboard sound of the Do of each instrument (0: the tone has none)
INSTRUMENTS = 7
HEARTBEAT_TICKS = 150   # the instrument, the speed and the state are said again every 3 s
LATE_TICKS = 10         # and 0.2 s after a message of the page (not at once: the line to the page drops the end of a burst)
NET_TICKS = 5           # @@n every 100 ms

ST_IDLE = 0
ST_DRIVE = 1
ST_HAND = 2
STATE_NAMES = ("idle", "drive", "hand")

# items of a message: 0 a command, 1 the instrument, 2 the speed
KEY_COMMAND = 0
KEY_INSTRUMENT = 1
KEY_SPEED = 2
CMD_DRIVE = 1
CMD_HAND = 2
CMD_STOP = 3
CMD_QUIT = 4
CMD_REPORT = 5

# the body lights for what is heard (musician.c), and at rest the lights of the mode in the menu (mode.c: FL, FR, BL, BR)
BODY_LIGHT = {"r": (1, 0, 0), "y": (1, 1, 0), "g": (0, 1, 0), "c": (0, 1, 1), "b": (0, 0, 1), "p": (1, 0, 1), "w": (1, 1, 1),
              "-": (0, 0, 0)}
MENU_LIGHT = ((0, 0, 1), (0, 1, 0), (1, 0, 0), (1, 1, 0))

# ---- hardware ---------------------------------------------------------------
beh = thymio.BEHAVIORS()
mot = thymio.MOTORS()
btn = thymio.BUTTONS()
snd = thymio.SOUND()
rgb = [thymio.LEDS_RGB(i) for i in range(4)]            # FL, FR, BL, BR
lego_f = [thymio.LEDS_LEGO_FRONT(i) for i in range(8)]
lego_b = [thymio.LEDS_LEGO_BACK(i) for i in range(8)]
ground_l = thymio.GROUND(0)
ground_r = thymio.GROUND(1)
colour_sensor = None    # made at the first reading (False: this robot has none)


def say(*parts):
    # The firmware sends stdout in batches: at 100 bytes, or after a second without output. A line
    # padded to 100 bytes goes out at once, ended by \x1e (record separator) instead of a newline
    # that would only follow in the next batch.
    s = "@@" + " ".join([str(p) for p in parts])
    print(s + " " * (99 - len(s)) + "\x1e", end="")


def clamp_speed(v):
    if v < MIN_SPEED:
        return MIN_SPEED
    if v > MAX_SPEED:
        return MAX_SPEED
    return v


def stop_sound():
    try:
        snd.stop()
    except Exception:
        pass


def ground_color(h, s, v):
    # The colour the sensor sees, from its hue (0..360), saturation and value (0..100): the thresholds of UpdateColor() in
    # main/color_sensor.c, except that a surface that is dark and grey is black here (the firmware calls it unknown; both are silent).
    # "?" is none of the eight.
    if s < 12:
        if v > 65:
            return "w"
        if v <= 20:
            return "k"
        return "?"
    if v <= 20:
        return "k"
    if h <= 10 or h > 350:
        return "r"
    if h <= 30:
        return "y"
    if h <= 80:
        return "g"
    if h <= 210:
        return "c"
    if h <= 260:
        return "b"
    if h <= 350:
        return "p"
    return "?"


def read_colour():
    global colour_sensor
    if colour_sensor is False:
        return "?"
    try:
        if colour_sensor is None:
            colour_sensor = thymio.COLOR_SENSOR()
        h, s, v = colour_sensor.get_hsv()
    except Exception:
        colour_sensor = False
        return "?"
    return ground_color(h, s, v)


class Edge:
    # the firmware's when(): true once, on the rising edge of the condition
    def __init__(self):
        self.prev = 0

    def __call__(self, cond):
        c = 1 if cond else 0
        r = c and not self.prev
        self.prev = c
        return r


class Musician:
    def __init__(self, speed, instrument, go):
        self.speed = clamp_speed(speed)
        self.instr = instrument if 0 <= instrument < INSTRUMENTS else 0
        self.go = go
        self.state = ST_IDLE
        self.quit = False
        self.ticks = 0
        self.beat = 0
        self.t0 = time.ticks_ms()
        self.t_last = self.t0
        # the colour sensor (Musician_Run)
        self.seen = "?"
        self.prev = None
        self.count = 0
        self.shown = "-"                # what is heard: a note colour, "w", "-" (silence), None (a sound that would not start)
        # the reading in progress
        self.reading = 0
        self.seq = 0
        self.onset = 0
        self.dist = 0
        # the wheels
        self.target = 0
        self.on_edge = 0
        self.lights_dirty = True
        self.lego_dirty = True
        self.e_left = Edge()
        self.e_right = Edge()
        self.e_fwd = Edge()
        self.e_back = Edge()
        self.e_center = Edge()
        # messages of the page (see rx_poll)
        self.rx_msg = -1
        self.rx_got = {}
        self.rx_last = -1

    # ---- reports ---------------------------------------------------------------
    def report_all(self):
        say("instr", self.instr)
        say("speed", self.speed)
        say("state", STATE_NAMES[self.state])
        self.beat = 0

    def report_n(self):
        say("n", time.ticks_diff(time.ticks_ms(), self.t0), self.state, self.instr, self.speed, self.seen,
            self.shown or "-", self.reading, self.seq, self.onset, self.dist, self.on_edge)

    # ---- the instrument and the speed (the arrows, or the page) ------------------------
    def set_instrument(self, i):
        if 0 <= i < INSTRUMENTS and i != self.instr:
            self.instr = i
            self.lego_dirty = True
            say("instr", i)

    def set_speed(self, v):
        v = clamp_speed(v)
        if v != self.speed:
            self.speed = v
            say("speed", v)

    # ---- starting and stopping ---------------------------------------------------------
    def begin(self, state):
        stop_sound()
        self.state = state
        self.reading += 1
        self.seq = 0
        self.onset = 0
        self.dist = 0
        self.prev = None
        self.count = 0
        self.shown = "-"
        self.lights_dirty = True
        say("state", STATE_NAMES[state])

    def halt(self):
        mot.set_speed(0, 0)
        self.target = 0
        stop_sound()
        self.state = ST_IDLE
        self.shown = "-"
        self.on_edge = 0
        self.lights_dirty = True
        say("state", "idle")

    # ---- the page's messages -----------------------------------------------------------
    def command(self, code):
        if code == CMD_DRIVE:
            if self.state != ST_DRIVE:
                self.begin(ST_DRIVE)
        elif code == CMD_HAND:
            if self.state != ST_HAND:
                self.begin(ST_HAND)
        elif code == CMD_STOP:
            if self.state != ST_IDLE:
                self.halt()
        elif code == CMD_QUIT:
            say("exit")
            self.quit = True
        elif code == CMD_REPORT:
            self.report_all()

    def item(self, key, v):
        if key == KEY_COMMAND:
            self.command(v)
        elif key == KEY_INSTRUMENT:
            self.set_instrument(v)
        elif key == KEY_SPEED:
            self.set_speed(v)

    def rx_poll(self):
        # The page tells the mode what to do: it writes the four body LEDs through the Bluetooth command (the firmware stores
        # what it is given, and these getters read it back). The same channel as the cards, learning and drawing pages. Twelve 4-bit
        # values make a frame:
        #   0 message number, 1 always 15 (the mode never writes 15 on that channel: this is what tells a frame from its own
        #   lights), 2 last-frame flag (8) + frame number, 3..10 eight nibbles of the message, 11 checksum.
        # The message is a number of items (two nibbles) then the items, five nibbles each: a key (two) and a value (three, signed 12
        # bits). Once complete the message is applied and answered by "@@ack n". The mode puts its own lights back.
        if rgb[0].get_intensity_green() != 15:
            return
        n = []
        for i in range(4):
            led = rgb[i]
            n.append(led.get_intensity_red())
            n.append(led.get_intensity_green())
            n.append(led.get_intensity_blue())
        total = 5
        for i in range(11):
            total += (i + 1) * n[i]
        if (total & 15) != n[11]:
            return
        self.lights_dirty = True        # the frame has set the body and Lego LEDs: they are drawn again
        self.lego_dirty = True
        if n[0] != self.rx_msg:
            self.rx_msg = n[0]
            self.rx_got = {}
            self.rx_last = -1
        self.rx_got[n[2] & 7] = n[3:11]
        if n[2] & 8:
            self.rx_last = n[2] & 7
        if self.rx_last < 0:
            return
        stream = []
        for i in range(self.rx_last + 1):
            if i not in self.rx_got:
                return
            stream += self.rx_got[i]
        self.rx_got = {}
        self.rx_last = -1
        count = stream[0] * 16 + stream[1]
        if len(stream) < 2 + 5 * count:
            return
        msg = self.rx_msg
        pos = 2
        for k in range(count):
            key = stream[pos] * 16 + stream[pos + 1]
            v = (stream[pos + 2] << 8) | (stream[pos + 3] << 4) | stream[pos + 4]
            if v >= 2048:
                v -= 4096
            pos += 5
            self.item(key, v)
        say("ack", msg)
        self.beat = HEARTBEAT_TICKS - LATE_TICKS

    # ---- the sounds (musician.c) --------------------------------------------------------
    def play(self, note):
        # False: the sound would not start (another one is still ending): it is tried again at the next tick
        try:
            if self.instr == 0:
                snd.play_tone(NOTE_FREQ[note], 0)           # until stopped
            else:
                stop_sound()
                snd.play_onboard(SOUND_FIRST[self.instr] + note)
        except Exception:
            return False
        return True

    def hear(self, c):
        # c is a note colour, "w" (silence, white lights) or "-" (silence, no light)
        self.lights_dirty = True
        if c == "w" or c == "-":
            stop_sound()
        elif not self.play(NOTE_COLOURS.index(c)):
            self.shown = None
            self.body(c)
            return
        self.shown = c
        self.seq += 1
        self.onset = self.dist
        say("p", self.reading, self.seq, c, self.onset)

    def listen(self):
        if self.seen != self.prev:
            self.count = 0
        self.prev = self.seen
        if self.count >= NEW_COLOR_THR:
            c = self.seen
            if c not in BODY_LIGHT:                          # black ("k") and none of the eight ("?")
                c = "-"
            if self.shown != c:
                self.hear(c)
        else:
            self.count += 1

    # ---- lights ---------------------------------------------------------------------------
    def body(self, c):
        # (the green channel of the front left LED never shows 15: it is what tells the page's messages, see rx_poll)
        r, g, b = BODY_LIGHT[c]
        for led in rgb:
            led.set_intensity(r * MAXB, g * MAXB, b * MAXB)

    def lights(self):
        if self.state == ST_IDLE:
            for i in range(4):
                r, g, b = MENU_LIGHT[i]
                rgb[i].set_intensity(r * MAXB, g * MAXB, b * MAXB)
        elif self.shown is not None:
            self.body(self.shown)
        self.lights_dirty = False

    def lego(self):
        for i in range(8):
            lego_f[i].intensity(MAXB if i == 7 - self.instr else 0)
            lego_b[i].intensity(0)
        self.lego_dirty = False

    # ---- one tick of the mode (Musician_Run) -----------------------------------------------
    def tick(self):
        status = btn.get_status()   # [BACKWARD, LEFT, CENTER, FORWARD, RIGHT]
        if self.e_center(status[2]):
            say("exit")
            self.quit = True
            return
        self.rx_poll()
        if self.quit:
            return
        now = time.ticks_ms()
        self.dist += self.target * time.ticks_diff(now, self.t_last)     # what the wheels were told during the tick that has passed
        self.t_last = now
        self.seen = read_colour()
        if self.e_fwd(status[3]):
            self.set_speed(self.speed + SPEED_INCREMENT)
        if self.e_back(status[0]):
            self.set_speed(self.speed - SPEED_INCREMENT)
        if self.e_right(status[4]):
            self.set_instrument((self.instr + 1) % INSTRUMENTS)
        if self.e_left(status[1]):
            self.set_instrument((self.instr + INSTRUMENTS - 1) % INSTRUMENTS)
        if self.go:
            state = self.go
            self.go = 0
            self.begin(state)
        self.target = 0
        self.on_edge = 0
        if self.state == ST_DRIVE:
            if ground_l.value() < EDGE_THR or ground_r.value() < EDGE_THR:
                self.on_edge = 1
            else:
                self.target = self.speed
        mot.set_speed(self.target, self.target)
        if self.state != ST_IDLE:
            self.listen()
        if self.lights_dirty:
            self.lights()
        if self.lego_dirty:
            self.lego()
        self.ticks += 1
        if self.ticks % NET_TICKS == 0:
            self.report_n()
        self.beat += 1
        if self.beat >= HEARTBEAT_TICKS:
            self.report_all()


def cleanup():
    # whatever happened (centre button, STOP from the page, an error): stop the motors and the sound, switch the LEDs off, give the
    # robot back
    try:
        mot.set_speed(0, 0)
        stop_sound()
        for led in rgb:
            led.set_intensity(0, 0, 0)
        for i in range(8):
            lego_f[i].intensity(0)
            lego_b[i].intensity(0)
    finally:
        beh.enable_behaviors()
        say("bye")


def run(speed=None, instrument=None, go=None):
    # speed: 50..500, instrument: 0..6, go: 0 wait at rest, 1 roll and read at once, 2 read by hand at once
    if speed is None:
        speed = SPEED
    if instrument is None:
        instrument = INSTRUMENT
    if go is None:
        go = GO
    beh.disable_behaviors()
    beh.enable_leds_proximity()
    try:
        stop_sound()
        m = Musician(speed, instrument, go)
        say("hello", 1)
        cal = mot.get_distance_calibration()
        say("cal", int(cal[0]), int(cal[1]))
        say("bat", thymio.get_battery_voltage())
        m.report_all()
        while not m.quit:
            t0 = time.ticks_ms()
            m.tick()
            left = TICK_MS - time.ticks_diff(time.ticks_ms(), t0)
            if left > 0:
                time.sleep_ms(left)
    finally:
        cleanup()
