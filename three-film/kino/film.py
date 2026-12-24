"""The cutting list. Every shot, in frames at 24 fps; the whole picture runs exactly 3:33.33."""
FPS = 24
TOTAL = 5120
CUTS = [  # name, first frame, last frame (exclusive)
    ('card_dark', 0, 120), ('s02_city', 120, 633), ('s03_title', 633, 792), ('s04a_run', 792, 960), ('s04b_eye', 960, 1092), ('s04c_leave', 1092, 1272), ('s05a_stairs', 1272, 1428),
    ('s05b_lift', 1428, 1680), ('s06a_facade', 1680, 1932), ('s06b_inside', 1932, 2088), ('s07a_drop', 2088, 2220), ('s07b_vessels', 2220, 2520), ('s08a_aisles', 2520, 2832), ('s08b_tin', 2832, 2892),
    ('black_tin', 2892, 3012), ('s09a_roof', 3012, 3192), ('s09b_answer', 3192, 3612), ('s09c_door', 3612, 3780), ('s10_dawn', 3780, 3924), ('s11_you', 3924, 4512), ('s12_close', 4512, 4608), ('black_knock', 4608, 4824), ('cards_end', 4824, 5120)]
START = {n: a for n, a, b in CUTS}
LEN = {n: b - a for n, a, b in CUTS}
def dur(n): return LEN[n] / FPS
def local(n, sec): return sec - START[n] / FPS
