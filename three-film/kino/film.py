"""The cutting list: every shot, every freeze, in frames at 24 fps.

Two clocks run through this picture. `film time` is what the audience sits through; `story time` is
what the people on screen live. They agree - except inside a question, where the story stops, the
camera does not, and the viewer has three seconds. tau() and when() convert between them, and the
renderer and the sound department both use them, so a drop that hangs in the air also hangs in the ear.
"""
FPS = 24

# shot: (story time at which the world stops, seconds it stays stopped, ramp down, ramp up, residual speed)
FREEZE = {
    's04a_run': (125 / 24, 5.40, .35, 0., .004), 's05b_lift': (3.95, 6.40, .14, .25, .003), 's06a_facade': (4.95, 5.60, .30, .20, .004),
    's07a_drop': (3.44, 7.10, .12, .08, .0005), 's07c_bite': (1.60, 4.90, .15, .12, .002), 's08a_aisles': (310 / 24, 6.90, .25, 0., .003)}
PART = {'s04q': ('s04a_run', 125), 's08q': ('s08a_aisles', 310)}          # a freeze rendered as its own roll: (shot, first film frame)


def spent(shot):
    """Story seconds that still pass while the world is stopped."""
    T0, H, a, b, c = FREEZE[shot]; return (1 + c) / 2 * (a + b) + c * (H - a - b)


def tau(shot, t):
    """Film time inside a shot -> story time."""
    if shot not in FREEZE: return t
    T0, H, a, b, c = FREEZE[shot]; x = t - T0
    if x <= 0: return t
    if x < a: return T0 + x - (1 - c) * x * x / (2 * a)
    y = T0 + (1 + c) / 2 * a
    if x < H - b: return y + c * (x - a)
    y += c * (H - a - b); z = x - (H - b)
    if x < H: return y + c * z + (1 - c) * z * z / (2 * b)
    return T0 + spent(shot) + x - H


def speed(shot, t):
    if shot not in FREEZE: return 1.
    T0, H, a, b, c = FREEZE[shot]; x = t - T0
    return 1. if x <= 0 or x >= H else 1 - (1 - c) * x / a if x < a else c if x < H - b else c + (1 - c) * (x - H + b) / b


def when(shot, s):
    """Story time -> film time inside a shot."""
    if shot not in FREEZE or s <= FREEZE[shot][0]: return s
    lo, hi = FREEZE[shot][0], s + FREEZE[shot][1] + 1
    for _ in range(50): m = (lo + hi) / 2; lo, hi = (m, hi) if tau(shot, m) < s else (lo, m)
    return hi


CUTS = [  # id, roll of negative (None = black), first frame on the roll, frames
    ('card', None, 0, 130), ('s02', 's02_city', 0, 513), ('s03', 's03_title', 0, 159), ('rule', 's03_rule', 0, 138),
    ('s04a', 's04a_run', 0, 125), ('q1', 's04q', 0, 130), ('flow', 's04d_flow', 0, 222), ('wall', 's04c_wall', 0, 152), ('eye', 's04b_eye', 0, 132),
    ('lift', 's05b_lift', 0, 398), ('stairs', 's05a_stairs', 0, 150), ('lock', 's05c_lock', 0, 88), ('push', 's05d_push', 0, 112),
    ('facade', 's06a_facade', 0, 412), ('inside', 's06b_inside', 0, 214),
    ('drop', 's07a_drop', 0, 312), ('vessels', 's07b_vessels', 0, 294), ('heater', 's07d_heater', 0, 252), ('bite', 's07c_bite', 0, 322), ('tub', 's07e_tub', 0, 166),
    ('aisles', 's08a_aisles', 0, 310), ('q5', 's08q', 0, 166), ('tin', 's08b_tin', 0, 60), ('black_tin', None, 0, 108), ('table', 's08c_table', 0, 172),
    ('roof', 's09a_roof', 0, 174), ('answer', 's09b_answer', 0, 558), ('door1', 's09c_door', 0, 112), ('within', 's09d_inside', 0, 104), ('bolts', 's09e_bolts', 0, 56), ('door2', 's09c_door', 118, 50), ('dawn', 's10_dawn', 0, 144),
    ('recap', None, 0, 298), ('you', 's11_you', 0, 588), ('close', 's12_close', 0, 96), ('knock', None, 0, 228), ('end', None, 0, 540)]
START, _f = {}, 0
for _n, _, _, _l in CUTS: START[_n] = _f; _f += _l
TOTAL = _f
LEN = {}                                                                      # frames to render on each roll
for _n, _r, _i, _l in CUTS:
    if _r: LEN[_r] = max(LEN.get(_r, 0), _i + _l)
LEN['s04a_run'], LEN['s08a_aisles'], LEN['s05a_stairs'], LEN['s09a_roof'] = 168, 312, 156, 180      # rolls that were shot a little longer


if __name__ == '__main__':
    for n, r, i, l in CUTS: print(f'{START[n] / FPS:7.2f}  {l / FPS:6.2f}  {n:10s} {r or "-"}')
    print(f'total {TOTAL} frames = {int(TOTAL / FPS // 60)}:{TOTAL / FPS % 60:05.2f}   final reel starts {START["you"] / FPS:.2f}')
