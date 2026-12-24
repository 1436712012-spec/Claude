"""What did a colour become?  Looks up any six-digit colour in the finished film: where its grain is, whether it can be seen, and what it plays in every scene.

  career.py 521314 000000 FFFFFF ...      prints one life per colour (needs build/bake and a census made with `tongchen --census`)"""
import os, sys
import numpy as np
N = 1 << 24; BAKE = os.environ.get("TONGCHEN_BAKE", "build/bake"); CENSUS = os.environ.get("TONGCHEN_CENSUS", "build/census")
TIMES = [14.6, 23.0, 35.0, 48.0, 60.0, 67.5, 74.0]; SCENES = ["web", "galaxy", "sea", "mountains", "tree", "eye", "title"]


def u8(name): return np.memmap(f"{BAKE}/{name}", np.uint8, "r")


class Census:
    """One moment of the film: x, y in short sides from the centre, depth, the picture's colour there, and whether the grain can be seen."""
    def __init__(s, t):
        f = f"{CENSUS}/p_{t:06.2f}.census"; s.p = np.memmap(f, np.float32, "r", shape=(3, N)); s.c = np.memmap(f, np.uint8, "r", offset=12 * N, shape=(4, N))
        s.x, s.y, s.z, s.seen = s.p[0], s.p[1], s.p[2], s.c[3]


def ids_of(codes):
    """Serial numbers of the grains born with these colours (0xRRGGBB)."""
    f = f"{BAKE}/where.i32"
    if not os.path.exists(f):
        code = u8("id_r.u8").astype(np.uint32) << 16 | u8("id_g.u8").astype(np.uint32) << 8 | u8("id_b.u8"); w = np.empty(N, np.int32); w[code] = np.arange(N, dtype=np.int32); w.tofile(f)
    return np.memmap(f, np.int32, "r")[np.asarray(codes)]


def galaxy_role(i):
    c = np.memmap(f"{BAKE}/gal_c.u8", np.uint8, "r", shape=(3, N)); r, g, b = (c[k][i].astype(np.int32) for k in range(3)); p = np.memmap(f"{BAKE}/gal_p.f32", np.float32, "r", shape=(3, N)); d = np.sqrt(sum(p[k][i] ** 2 for k in range(3)))
    dust = u8("gal_s.u8")[i] == 255
    return np.select([dust, d > 1.98, r > 2.4 * g, (r > b) & (d < .30), r > b], [4, 5, 3, 0, 1], 2)      # 0 core, 1 old disc, 2 blue arm, 3 nebula, 4 dust lane, 5 far star


GALAXY = ["银心的老恒星", "盘面上的暖色恒星", "旋臂上的蓝色恒星", "粉色星云", "暗尘带", "远处的孤星"]
SEA = {0: "海水", 1: "月亮", 2: "座头鲸的身体", 3: "鲸的鳍", 4: "鲸的鳍", 5: "浪花", 6: "星星", 7: "海雾", 8: "月晕"}
MOUNT = {**SEA, 9: "青绿山石", 10: "山上的金线", 11: "山间云雾", 12: "松树", 13: "鹤"}; TREE = {**MOUNT, 14: "树枝", 15: "枝头的花", 16: "飘落的花瓣", 17: "花粉"}
EYE = ["虹膜", "眼白", "上眼睑", "下眼睑", "上睫毛", "下睫毛", "泪线", "眼中的高光", "瞳孔里的星系", "浮尘"]


def life(code):
    i = int(ids_of([code])[0]); r = [None, GALAXY[int(galaxy_role(np.array([i]))[0])], SEA[int(u8("sea_k.u8")[i])], MOUNT[int(u8("mt_k.u8")[i])], TREE[int(u8("tr_k.u8")[i])], EYE[int(u8("eye_k.u8")[i])], None]; out = []
    for t, name, role in zip(TIMES, SCENES, r):
        c = Census(t); x, y = float(c.x[i]), float(c.y[i]); out.append((name, role, x, y, bool(c.seen[i]), abs(x) < .5 and abs(y) < .889, tuple(int(c.c[k][i]) for k in range(3))))
    return i, out


if __name__ == "__main__":
    for h in sys.argv[1:]:
        i, l = life(int(h.lstrip("#"), 16)); print(f"#{h.upper()}  grain {i}")
        for name, role, x, y, seen, inside, rgb in l: print(f"   {name:10s}{role or '-':10s} at {x:+.2f},{y:+.2f}  {'seen' if seen else 'hidden':7s}{'' if inside else 'outside 9:16 '}{rgb}")
