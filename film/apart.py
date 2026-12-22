"""《六句话，一句是假的》编舞：把《最长的一夜》当着观众的面拆开。

引擎、线稿、星空、城市都来自第一支片子，这里只写新的动作：
  1  圆环是线轴，线从头抽到尾，绷成一根弦
  2  弦的一头接着琴键，笔尖走多高，线就压哪个键
  3  每个音留下一个光点，升上夜空，落在真实的星位上
  4  星星落下来，一天一颗，排成北京一年的昼长曲线
  5  画面一拍拆掉一层，剩下控制点；控制点再飞回它在源代码里的位置
  6  圆环转一圈，六个人依次经过，然后揭晓
时间都在 100 BPM 的格子上。apart_music.py 共用这里的时间表和音符表。
"""
import inspect
import math
import re
from datetime import date, datetime, timedelta, timezone

import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator

import line as LN
import show as SH
from show import AMBER, ARC, CCOST, DIM, IDX, KMAX, LEN, MARK, N, NIGHT, PTS, R_RING, S_END, STEP, WID, bump, keyed, lin, put, sm, sm5

BEAT, BAR, TOTAL = 0.6, 2.4, 60.0
T1, T2, T3, T4, T5, T6, T7 = 3.6, 10.8, 19.2, 27.6, 34.8, 43.2, 48.0      # 六句话与揭晓
T_PULL0, T_PULL1, T_TAUT = 4.2, 8.1, 8.4                                 # 抽线、绷紧
T_PEN0, T_PEN1, T_PLAY0, T_PLAY1 = 11.4, 17.4, 17.7, 18.9                # 画骑手、整条轮廓快放一遍
T_LAND, T_NAMES = 20.4, 22.2                                             # 光点陆续落到星位、连线与星名
T_DN0, T_DN1, T_UP0, T_UP1 = 29.4, 31.8, 32.4, 34.5                      # 走昼长曲线
T_FULL, T_STRIP, T_DOTS, T_NUM, T_FLY = 36.6, 37.2, 40.8, 41.4, 42.0     # 完整画面、逐层拆、控制点、坐标、回到代码
T_WHEEL, T_MADE, T_MET, T_WHO, T_ASK, T_BACK = 44.4, 49.8, 51.6, 52.8, 56.4, 59.5

SH.FONT["code"] = ("/usr/share/fonts/truetype/lxgw-wenkai/LXGWWenKaiMono-Regular.ttf", 0)

PEOPLE = [  # 标签, 弧长起止, 圆环上居中的位置
    ("多摆一副碗筷的人", "table", "rider", 3.30), ("送了四十份饭的人", "rider", "student", 5.38), ("同一页读四遍的人", "student", "train", 7.45),
    ("离家九百公里的人", "train", "newborn", 10.75), ("头一回抱孩子的人", "newborn", "valley", 13.45), ("给你留着灯的人", "home", "end", 19.35)]


# ---------------------------------------------------------------- 骑手的轮廓变成音符（画面和配乐共用）
def _ease(u, r=0.08):
    u = np.clip(u, 0, 1)
    return np.where(u < r, u * u / (2 * r), np.where(u > 1 - r, 1 - r - (1 - u) ** 2 / (2 * r), u - r / 2)) / (1 - r)


_RA0, _RA1 = MARK["rider"] + 0.12, MARK["student"] - 0.02


def rider_arc(t):
    """笔从右往左画：弧长从骑手末尾走回开头，速度仍按弯急弯缓分配。"""
    c1, c0 = np.interp([_RA1, _RA0], ARC, CCOST)
    return float(np.interp(c1 + (c0 - c1) * float(_ease((t - T_PEN0) / (T_PEN1 - T_PEN0))), CCOST, ARC))


SCALE = (2, 4, 6, 9, 11, 1)      # D 大调去掉 G，叠在持续的 D、A 上怎么走都协和


def pitch(h):
    """高度 → 音高：地面是 D4，一个半音 0.0526 个单位。和第一支片子同一个公式。"""
    raw = 62 + 27 * min(1.05, h / 1.42)
    m = min((abs(raw - q), q) for q in range(int(raw) - 4, int(raw) + 5) if q % 12 in SCALE)[1]
    return raw, m


def _notes():
    out, last, lraw = [], None, 0
    for i in range(int(round((T_PEN1 - T_PEN0) / 0.15)) + 1):
        t = T_PEN0 + 0.15 * i
        a = rider_arc(t)
        j = min(N - 1, int(a / STEP))
        raw, m = pitch(float(PTS[j, 1]))
        if last is not None and ((i % 2 and abs(raw - lraw) < 2.2) or (i % 4 and m == last)):
            continue                    # 弱拍只留走动明显的音；同一个音只在拍点上重复
        out.append((t, m, j, 1.0 if i % 4 == 0 else 0.8 if i % 2 == 0 else 0.66))
        last, lraw = m, raw
    return out


def _replay():
    out = []
    for i in range(16):
        t = T_PLAY0 + 0.075 * i
        j = int(np.interp(_RA0 + (_RA1 - _RA0) * i / 15, ARC, np.arange(N)))
        out.append((t, pitch(float(PTS[j, 1]))[1], j, 0.5))
    return out


NOTES, REPLAY = _notes(), _replay()


def clock(t):
    """第六句以后的星空和云从片尾倒着算钟点：放到最后一帧，正好接回开头那片天。"""
    return t - TOTAL if t >= T6 else t


def shape(t):
    """线上人物的动作。最后几秒慢慢对回开头那一刻的姿势，循环时不会抖一下。"""
    w = float(sm(TOTAL - 3.6, TOTAL, t))
    p = SH.deform(52 + t)
    return p if w <= 0 else p * (1 - w) + SH.deform(52 + t - TOTAL) * w


def day_len(t):
    """昼长曲线上走到第几天（浮点）。"""
    b = int(np.argmin(SH._raw))
    if t < T_DN1:
        return b * np.clip((t - T_DN0) / (T_DN1 - T_DN0), 0, 1)
    return b + (len(SH._raw) - 1 - b) * float(np.clip((t - T_UP0) / (T_UP1 - T_UP0), 0, 1))


def pen_arc(t):
    """第四、五句：笔先走昼长曲线，再一口气把房子画完。"""
    i0, i1 = IDX["valley_top"], IDX["valley_end"]
    if t < T5:
        x = PTS[i0, 0] + (PTS[i1, 0] - PTS[i0, 0]) * day_len(t) / (len(SH._raw) - 1)
        return float(np.interp(x, PTS[i0:i1 + 1, 0], ARC[i0:i1 + 1]))
    c0, c1 = np.interp([ARC[i1], LEN], ARC, CCOST)
    return float(np.interp(c0 + (c1 - c0) * float(_ease((t - T5) / (T_FULL - T5), 0.12)), CCOST, ARC))


# ---------------------------------------------------------------- 控制点与源代码：点从哪一行来，就飞回哪一行
class _Tap(LN.Pen):
    """照常画线，顺手记下每个控制点。"""
    log = []

    def _note(self, pts):
        self.log += [(self.ox + q[0], q[1], len(self.p)) for q in map(self._tf, pts)]

    def L(self, *p):
        self._note(p)
        return super().L(*p)

    def S(self, *p, **k):
        self._note(p)
        return super().S(*p, **k)


def _controls():
    keep, LN.Pen, _Tap.log = LN.Pen, _Tap, []
    try:
        p = _Tap(0.0, LN.LAMP_H)
        p.p[-1] = (float(PTS[IDX["home"], 0]), float(PTS[IDX["home"], 1]), 0.0)
        p.ox = p.p[-1][0]
        LN.home(p)
    finally:
        LN.Pen = keep
    return np.array([q[:2] for q in p.log])


CTRL = _controls()
PAIR = re.compile(r"\([^()]+, [^()]+\)")


def listing(cols):
    """把画房子的函数排成代码页，坐标对不拆行。返回 [(行, 列, 文字, 第几个控制点或 None)]。"""
    wide = lambda w: sum(2 if ord(c) > 0x2E80 else 1 for c in w)
    word = re.compile(r"( *)(" + PAIR.pattern + r"|[^\s(]+\(|[^\s(]+|\()([),]*)")
    out, row, n = [], 0, 0
    for ln in inspect.getsource(LN.home).rstrip().split("\n"):
        col = 0
        for gap, w, tail in word.findall(ln):
            if col and col + len(gap) + wide(w + tail) > cols:
                row, col, gap = row + 1, 8, ""
            col += len(gap)
            pair = bool(PAIR.fullmatch(w))
            out.append((row, col, w, n if pair else None))
            n += pair
            col += wide(w)
            if tail:
                out.append((row, col, tail, None))
                col += len(tail)
        row += 1
    assert n == len(CTRL), (n, len(CTRL))
    return out


# ---------------------------------------------------------------- 今晚零点的星空
def _precess(v, year):
    """J2000 → 当年的平赤道：二十七年差了三分之一度，要拿来对天就补上。"""
    T = (year - 2000) / 100
    ze, z, th = (math.radians(q / 3600) for q in (2306.2181 * T + 0.30188 * T * T, 2306.2181 * T + 1.09468 * T * T, 2004.3109 * T - 0.42665 * T * T))
    Rz = lambda a: np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1]])
    Ry = lambda a: np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]])
    return v @ (Rz(-z) @ Ry(th) @ Rz(-ze)).T


STAR = {"参宿四": (88.793, 7.407), "参宿五": (81.283, 6.350), "参宿三": (83.002, -0.299), "参宿二": (84.053, -1.202), "参宿一": (85.190, -1.943),
        "参宿六": (86.939, -9.670), "参宿七": (78.634, -8.202), "觜宿一": (83.784, 9.934), "天狼星": (101.287, -16.716), "南河三": (114.825, 5.225),
        "毕宿五": (68.980, 16.509), "昴星团": (56.871, 24.105), "五车二": (79.172, 45.998)}
ORION = ["参宿四 觜宿一", "觜宿一 参宿五", "参宿五 参宿三", "参宿三 参宿二", "参宿二 参宿一", "参宿一 参宿四", "参宿三 参宿七", "参宿一 参宿六", "参宿七 参宿六"]
TRIANGLE = ["参宿四 天狼星", "天狼星 南河三", "南河三 参宿四"]


class Night(SH.Sky):
    """北京 2026-12-24 零点（前后几天的零点都差不多），画面中心略偏东南，猎户和天狼一起入画。"""

    def __init__(self, pan):
        super().__init__()
        self.raw = self.v
        self.v = _precess(self.v, 2026.98)
        self.t0 = datetime(2026, 12, 24, 0, 0, tzinfo=timezone(timedelta(hours=8)))
        self.pan = math.radians(pan)
        u = lambda r, d: np.array([math.cos(d) * math.cos(r), math.cos(d) * math.sin(r), math.sin(d)])
        self.name = {k: int(np.argmax(self.raw @ u(*map(math.radians, q)))) for k, q in STAR.items()}

    def rot(self, t):
        jd = (self.t0 + timedelta(minutes=(clock(t) - 24.0) * 0.5)).timestamp() / 86400 + 2440587.5
        a, la = math.radians((280.46061837 + 360.98564736629 * (jd - 2451545.0) + 116.40) % 360), math.radians(39.90)
        c, s = math.cos(a), math.sin(a)
        up = np.array([math.cos(la) * c, math.cos(la) * s, math.sin(la)])
        south = np.array([math.sin(la) * c, math.sin(la) * s, -math.cos(la)])
        west = np.array([s, -c, 0.0])
        cp, sp = math.cos(self.pan), math.sin(self.pan)       # 视线往东转，星星往右（西）挪
        return np.stack([west * cp + south * sp, up, south * cp - west * sp])

    def place(self, t, x0, y0, sc):
        d = self.v @ self.rot(t).T
        x, y, Z = self.project(d, x0, y0, sc, 0.62)
        return x, y, Z, d[:, 1]


# ---------------------------------------------------------------- 竖着的琴键
class Keys:
    BLACK = (1, 3, 6, 8, 10)

    def __init__(self, x, w, y62, sem, lo, hi, s):
        q = 4
        self.x, self.w, self.y62, self.sem = int(round(x)), int(round(w)), y62, sem
        self.top = int(math.floor(self.y(hi + 0.5)))
        h = int(math.ceil(self.y(lo - 0.5))) - self.top
        W, H = self.w * q, h * q
        yy, xx = np.mgrid[0:H, 0:W]
        yy, xx = yy / q + self.top, xx / q
        black = np.zeros((H, W), bool)
        self.box = {}
        for m in range(lo, hi + 1):
            if m % 12 in self.BLACK:
                b = (np.abs(yy - self.y(m)) < sem * 0.46) & (xx < self.w * 0.60)
                black |= b
                self.box[m] = b
        gap = np.zeros((H, W), bool)
        for m in range(lo, hi + 1):
            if m % 12 not in self.BLACK:
                up = self.y(m + 1) if (m + 1) % 12 in self.BLACK else self.y(m + 0.5)
                dn = self.y(m - 1) if (m - 1) % 12 in self.BLACK else self.y(m - 0.5)
                self.box[m] = (yy > up) & (yy < dn) & ~black
                gap |= np.abs(yy - up) < 0.8 * s
        down = lambda a: a.reshape(h, q, self.w, q, *a.shape[2:]).mean((1, 3))
        t = xx / self.w
        v = (yy - self.top) / h
        ivory = lin("#9FB0C8", 0.17) * (1 - v)[..., None] + lin("#E2C49C", 0.17) * v[..., None]      # 上头映着夜空，下头映着地上的光
        img = ivory * (0.45 + 0.65 * t ** 1.5)[..., None]
        img = np.where(gap[..., None], img * 0.12, img)
        ebony = lin("#20222C") * 0.55
        img = np.where(black[..., None], ebony * (0.6 + 1.6 * np.exp(-((t - 0.56) / 0.03) ** 2))[..., None], img)
        edge = np.clip((self.w - xx) / (3 * s), 0, 1)
        self.img = np.ascontiguousarray((down(img * edge[..., None])).astype(np.float32))
        self.mul = np.ascontiguousarray((1 - down(edge)).astype(np.float32))
        self.box = {m: down(b.astype(np.float32) * (1 - 0.8 * gap)).astype(np.float32) for m, b in self.box.items()}

    def y(self, m):
        return self.y62 - (m - 62) * self.sem

    def draw(self, E, op, lit):
        if op <= 0.002:
            return
        E.layer(self.img, self.x, self.top, op, self.mul)
        for m, k in lit.items():
            b = self.box.get(m)
            if b is not None and k > 0.01:
                r = np.flatnonzero(b.any(1))
                b = b[r[0]:r[-1] + 1]
                E.layer(b[..., None] * np.array([1.0, 0.56, 0.20], np.float32) * k, self.x, self.top + int(r[0]), op)


# ---------------------------------------------------------------- 天色：借第一支片子各个时刻的颜色
_LOOK = [(0.0, 53.0), (8.1, 53.0), (10.2, 12.0), (18.9, 12.0), (21.0, 35.6), (33.6, 35.6), (36.4, 46.6), (43.1, 46.6), (43.6, 53.0), (48.0, 53.0), (54.0, 53.6), (59.0, 53.0), (TOTAL, 53.0)]
_DEEP = np.r_[np.full(3, 0.30), np.full(3, 0.55), np.ones(6), np.ones(3), 0.4, np.ones(3), 0.5, np.ones(3)]      # 圆环那几幕把天边压暗
look = keyed([(t, np.concatenate([SH.SKY(q), SH.GLOW(q), SH.CLOUD(q), SH.AMB(q)]) * (_DEEP if q > 50 else 1)) for t, q in _LOOK])
STARS = keyed([(0, 1.5), (8.1, 1.6), (10.2, 0.50), (19.2, 0.50), (21.6, 2.5), (27.6, 2.5), (29.4, 1.1), (34.8, 1.1), (36.4, 0.9), (43.2, 0.9), (43.7, 1.5), (TOTAL, 1.5)])
MILKY = keyed([(0, 0.7), (8.1, 0.7), (10.2, 0.05), (19.2, 0.05), (21.6, 0.9), (27.6, 0.9), (29.4, 0.45), (34.8, 0.45), (36.4, 0.25), (43.2, 0.25), (43.7, 0.7), (TOTAL, 0.7)])
GROUND = keyed([(8.1, 0.0), (9.9, 1.0), (T_STRIP + 0.6, 1.0), (T_STRIP + 0.72, 0.0)])
CITY = keyed([(8.4, 0.0), (10.2, 1.0), (28.0, 1.0), (29.2, 0.0), (35.2, 0.0), (36.4, 1.0), (T_STRIP + 1.2, 1.0), (T_STRIP + 1.32, 0.0)])
CLOCK = PchipInterpolator([0, 10, 19.2, 22.8, 27.6, 29.6, 34.0, 60], [300, 300, 300, 440, 470, 560, 803, 805])     # 城市的钟：第三句里窗户一扇扇熄灭
FLAKES = keyed([(8.4, 0), (10.8, 2600), (19.2, 2600), (20.6, 0), (29.4, 0), (31.0, 500), (34.8, 500), (36.4, 700), (TOTAL, 700)])
_wt = np.arange(0, TOTAL + 0.02, 0.01)
_wv = np.array([-0.14 - 1.0 * float(bump(10.2, 11.6, 18.6, 20.0, q)) for q in _wt])
_wx = np.r_[0, np.cumsum(_wv[1:] * 0.01)]
FLICK = (1, 1, .15, .9, 1, 1, 1, .2, .1, 1, .3, 1, 1, 1, 1, 1, .7, .15, 1, 1, 1, 1, 1, 1, .25, 1, 1, 1, 1, 1, 1, .6, .2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, .4, 1)
LAYERS = [("雪", "{flakes} 片"), ("地面", "每个像素现算"), ("城市", "28 栋楼 397 盏灯"), ("星空", "5044 颗星"), ("天空", "6 种颜色"), ("光", "7 层模糊"), ("线", "84 个点")]


def strip(i, t):
    """第 i 层还剩多少（1 完整，0 拆掉）。第六句一到，全部回来。"""
    a = T_STRIP + BEAT * i
    return float(1 - sm(a, a + 0.10, t)) if t < T6 else 1.0


# ---------------------------------------------------------------- 圆环的转角
def _smooth_s():
    """线被抽走时，抽线点沿圆环平稳前进：把笔迹里来回绕的小圈抹平。"""
    k = int(2.6 / STEP)
    w = np.hanning(2 * k + 1)
    return np.maximum.accumulate(np.convolve(np.pad(PTS[:, 0], k, "edge"), w / w.sum(), "valid"))


_SS = _smooth_s()
_ROT_T = KMAX * (PEOPLE[0][3] - S_END)
_R0 = -(2 * math.pi + _ROT_T) / (TOTAL - T7)        # 揭晓以后慢慢转，恰好在片尾转满一圈
_WHEEL = PchipInterpolator([T_WHEEL, 45.6, 46.2, 46.8, 47.4, T7], [19.35] + [PEOPLE[i][3] for i in (4, 3, 2, 1, 0)])


def pulled(t):
    """已经抽走的弧长：越抽越快。"""
    u = np.clip((t - T_PULL0) / (T_PULL1 - T_PULL0), 0, 1)
    return LEN * float(0.25 * u + 0.75 * u ** 2.1)


def spin(t, th0):
    if t < T6:
        a = _R0 * t
        b = 2 * math.pi + KMAX * (float(np.interp(pulled(t), ARC, _SS)) - S_END) - th0
        return a + (b - a) * float(sm5(T1 + 0.3, T_PULL0 + 0.5, t))
    if t < T_WHEEL:
        return 0.0
    if t < T7:
        return KMAX * (float(_WHEEL(t)) - 19.35) + KMAX * (19.35 - S_END) * float(sm(T_WHEEL, 45.4, t))
    return _ROT_T + _R0 * (t - T7)


# ---------------------------------------------------------------- 影片
LAYOUT = {
    True: dict(ring=(540, 905, 104), spool=(560, 1010, 104), rider=(5.33, 415, 1310, 640), drop=700, valley=(16.468, 250, 1250, 540), home=(19.44, 444, 1310, 540),
               wheel=(540, 1060, 236), keys=(40, 116, 60, 91), hdr=(92, 285), big=(92, 405, 62, 90), sub=(94, 468, 36), pan=7.5, sky=(540, 1150),
               read=(92, 712), layer=(988, 584, 52, "r"), code=(92, 548, 20, 26, 90), tag=(540, 1730),
               roll=(38, ((141, 250), (575, 250), (141, 318), (575, 318), (141, 386), (575, 386)))),
    False: dict(ring=(960, 556, 97), spool=(740, 570, 97), rider=(5.33, 400, 850, 800), drop=380, valley=(16.468, 300, 850, 662), home=(19.44, 398, 832, 700),
                wheel=(720, 838, 222), keys=(118, 120, 60, 89), hdr=(118, 218), big=(1322, 392, 56, 80), sub=(1324, 540, 34), pan=6, sky=(720, 800),
                read=(1322, 732), layer=(1322, 640, 46, "l"), code=(118, 296, 17, 18.6, 132), tag=(720, 1000),
                roll=(36, ((1435, 300), (1435, 520), (1435, 740), (140, 950), (140, 800), (140, 300)))),
}


class Film:
    def __init__(self, W, H, fps=30, shutter=0.5):
        from engine import Engine
        self.E = Engine(W, H)
        self.W, self.H, self.fps, self.sh = W, H, fps, shutter / fps
        self.v = H > W
        self.s = s = W / 1080 if self.v else H / 1080
        self.f = 2300.0 * s
        self.L = LAYOUT[self.v]
        self.sky = Night(self.L["pan"])
        self.city = SH.City()
        k = self.L["rider"][1]
        x, w, lo, hi = self.L["keys"]
        self.keys = Keys(x * s, w * s, self.L["rider"][2] * s, 1.42 / 27 * k * s, lo, hi, s)
        # 抽线点：从左下角的固定点向圆环引切线
        cx, cy, k = self.L["spool"]
        self.anchor = (-80 * s, self.L["rider"][2] * s)
        dx, dy = cx * s - self.anchor[0], self.anchor[1] - cy * s
        self.th0 = -(math.atan2(dy, dx) + math.asin(R_RING * k * s / math.hypot(dx, dy)))
        self._targets()
        self._code()

    # ------------------------------------------------ 镜头
    def drop(self, t):
        return self.L["drop"] * self.s * float(sm5(T3, T3 + 1.8, t) - sm5(T4, T4 + 1.7, t))

    def cam(self, t, cx, k, yg, px):
        s = self.s
        k, yg, px = k * s, yg * s + self.drop(t), px * s
        return cx, 0.30, self.f / k, self.f, px, yg - k * 0.30, yg

    def flat(self, t):
        """平地镜头：(cx, cy, cz, f, px, py, 地面线)。骑手到山谷是在镜头朝天、地面出画时换的机位。"""
        L = self.L
        if t < 24.0:
            return self.cam(t, *L["rider"])
        e = float(sm5(T5, T_FULL, t))
        a, b = L["valley"], L["home"]
        cx, yg, px = (p + (q - p) * e for p, q in ((a[0], b[0]), (a[2], b[2]), (a[3], b[3])))
        return self.cam(t, cx, math.exp(math.log(a[1]) + (math.log(b[1]) - math.log(a[1])) * e), yg, px)

    def horizon(self, t):
        """星空的地平线。换机位时星星不能跟着跳，等镜头落回地面的路上再慢慢对上。"""
        if not T3 < t < T4 + 1.7:
            return self.flat(t)[5]
        a, b = (self.cam(t, *self.L[k])[5] for k in ("rider", "valley"))
        return a + (b - a) * float(sm5(T4, T4 + 1.7, t))

    def ring(self, t):
        """卷起来的镜头：返回 (镜头, 曲率)。"""
        L, s = self.L, self.s
        if t < T6:
            e = float(sm5(T1, T1 + 1.0, t))
            rx, ry, k = (a + (b - a) * e for a, b in zip(L["ring"], L["spool"]))
            return (S_END, -R_RING, self.f / (k * s), self.f, rx * s, ry * s, (ry - R_RING * k) * s), KMAX
        cx0, k0, y0, p0 = L["home"]
        p1, y1, k1 = L["wheel"]
        rx, ry, k2 = L["ring"]
        e = float(sm5(T6, T_WHEEL, t))
        g = float(sm5(T7 - 0.45, T7 + 0.75, t))
        k = math.exp(math.log(k0) + (math.log(k1) - math.log(k0)) * e + (math.log(k2) - math.log(k1)) * g)
        cx, cy = cx0 + (S_END - cx0) * e, 0.30 + (-R_RING - 0.30) * e
        w = (1 / k - 1 / k1) / (1 / k2 - 1 / k1) if g > 0 else 0.0
        px = p0 + (p1 - p0) * e + (rx - p1) * w
        yg = y0 + (y1 - y0) * e + (ry - R_RING * k2 - y1) * w
        return (cx, cy, self.f / (k * s), self.f, px * s, (yg - k * cy) * s, yg * s), KMAX * e

    @staticmethod
    def px(c, x, h, z=0.0):
        q = c[3] / (c[2] - z)
        return c[4] + (x - c[0]) * q, c[5] - (h - c[1]) * q

    @staticmethod
    def bend(x, h, kap, rot):
        """和引擎里同一个弯曲公式：平地坐标 → 圆环上的平面坐标。"""
        d = np.asarray(x, float) - S_END
        ph = kap * d
        X = d * np.sinc(ph / np.pi) + h * np.sin(ph)
        Y = -kap * d * d * 0.5 * np.sinc(ph / 2 / np.pi) ** 2 + h * np.cos(ph)
        if rot and kap > 1e-4:
            Y = Y + 1 / kap
            X, Y = math.cos(rot) * X - math.sin(rot) * Y, math.sin(rot) * X + math.cos(rot) * Y - 1 / kap
        return X + S_END, Y

    # ------------------------------------------------ 引擎参数
    def par(self, t, a, b, c, kap=(0.0, 0.0, 0.0), rot=(0.0, 0.0), **kw):
        W, H, s = self.W, self.H, self.s
        p = dict(t=t, nsub=6, S=S_END, seed=int(round(t * 1000)) % 100000)
        for q, m in ((0, a), (1, b)):
            for n, v in zip(("x", "y", "z", "f", "px", "py"), m):
                p[f"c{q}{n}"] = v
        p.update(k0=kap[0], k1=kap[1], rot0=rot[0], rot1=rot[1], tip0=1e6, tip1=1e6)
        k, kp = c[3] / c[2], kap[2]
        low = H * 1.05                 # 圆环那几幕，天边在画面外
        g = max(1e-4, c[1] + 0.5 * kp * (c[1] ** 2 + c[2] ** 2))
        base = c[5] + c[3] * math.tan(min(1.2, math.sqrt(2 * g * kp))) if kp > 0 else self.horizon(t)
        u = float(sm(0.0, KMAX, kp))
        if t < T_PULL1 + 2:
            u = 1 - float(sm(T_PULL1 - 0.6, T_PULL1 + 1.4, t))
            base = self.horizon(t)
        hy = min(base * (1 - u) + low * u if u < 1 else low, H * 1.6)
        q = look(t)
        w = strip(4, t)
        p.update(hy=hy, skyh=H * (0.62 if self.v else 0.74) * (1 + 0.45 * u), e1=0.17, e2=0.52)
        for i in range(4):
            p[f"s{i}r"], p[f"s{i}g"], p[f"s{i}b"] = q[3 * i:3 * i + 3] * w
        gl, cl, am = q[12:16], q[16:20], q[20:23]
        p.update(gx=W * (0.66 if kp == 0 else 0.5), gy=hy, gw=W * (0.55 if self.v else 0.36), gh=H * 0.085, gr=gl[0] * gl[3] * w, gg=gl[1] * gl[3] * w, gb=gl[2] * gl[3] * w)
        p.update(cloud=cl[3] * w, clr=cl[0], clg=cl[1], clb=cl[2], cloudt=clock(t) * 0.09)
        p.update(ambr=am[0], ambg=am[1], ambb=am[2], icer=0.010, iceg=0.020, iceb=0.036)
        fl = 1 - float(sm(0.02, 0.13, kp))
        p.update(refl=0.90 * fl, rough=0.0085, shore=1 - 0.7 * float(sm(0.02, 0.2, kp)), ground=1.0)
        lw = float(np.clip(1.62 * (k / (480 * s)) ** 0.42, 0.88, 1.8)) * s
        p.update(width=lw, halo=0.20, linegain=2.35, tipgain=0, tipsize=3.4 * s, lightgain=0.060)
        p.update(flakes=0, fall=0.42, wind=float(np.interp(t, _wt, _wv)), windx=float(np.interp(t, _wt, _wx)), flakegain=1.05, snowt=t + 40, aper=30.0 * s)
        p.update(bloom=0.115, expo=1.0, vig=0.22, grain=2.3)
        p.update(kw)
        return p

    # ------------------------------------------------ 小画笔
    def dot(self, x, y, x1=None, y1=None, r=3.0, I=1.0, col=(1.0, 0.70, 0.36)):
        """一颗光点（可带拖尾），I 是中心亮度。返回 stars() 用的一行。"""
        x1, y1 = (x, y) if x1 is None else (x1, y1)
        r *= self.s
        g = I * (2 * math.pi * r * r + math.hypot(x1 - x, y1 - y) * r * 2.5066)
        return x, y, x1, y1, r, col[0] * g, col[1] * g, col[2] * g

    def pen(self, x, y, k=1.0):
        E, s = self.E, self.s
        E.stars(np.array([self.dot(x, y, r=3.4, I=30 * k, col=(1, .86, .62))], np.float32))
        E.corona(x, y, 3 * s, 30 * s, lin("#FFB464", 0.42 * k), 1.0)

    def glowline(self, t):
        """画完的线自己也在呼吸：明暗沿着线慢慢流动，圆环上还有几点光绕着跑。"""
        w = float(sm(TOTAL - 3.6, TOTAL, t))
        I, T = 0.0, 0.0
        for q, k in ((t, 1 - w), (t - TOTAL, w)):
            if k > 0:
                I = I + k * 1.02 * (1 + 0.16 * np.sin(ARC * 1.7 + q * 1.3) * np.sin(ARC * 0.53 - q * 0.7) + 0.05 * np.sin(ARC * 2.9 + q * 7.0))
                T = T + k * (0.20 + 0.10 * np.sin(ARC * 0.9 + q * 0.7))
        if t < T_PULL1 or t > T6:
            for k in range(6):                      # 十五秒绕一圈，首尾循环接得上
                g = np.exp(-(((ARC - (t / 15 + k / 6) % 1 * LEN) + LEN / 2) % LEN - LEN / 2) ** 2 / 0.7)
                I, T = I + 0.85 * g, T + 0.35 * g
        return I, T

    def body(self, t):
        st = np.empty((N, 6), np.float32)
        st[:, :3] = shape(t)
        st[:, 3], st[:, 4] = self.glowline(t)
        st[:, 5] = WID
        return st

    def heavens(self, t0, t1, t, y0, y1, amp, mk, below, hide=None, big=None):
        """星空：y0、y1 是快门两端的地平线高度。hide 是每颗星的亮度系数，big 是放大量（0 不变）。"""
        W, H, s, S = self.W, self.H, self.s, self.sky
        x0, sc = self.L["sky"][0] * s, self.L["sky"][1] * s
        if amp > 0.01:
            xa, ya, Z, al = S.place(t0, x0, y0, sc)
            xb, yb, _, _ = S.place(t1, x0, y1, sc)
            tw = 1 + 0.22 * np.sin(t * 5.1 + S.tw[:, 0]) * np.sin(t * 3.3 + S.tw[:, 1])
            e = S.flux * tw * amp * (1.0 if below else np.clip(al / 0.16, 0, 1)) * (1.0 if hide is None else hide)
            ok = (Z > -0.55) & (xa > -9) & (xa < W + 9) & (ya > -90) & (ya < H + 90) & (np.hypot(xb - xa, yb - ya) < 200 * s) & (e > 0.006) & (below | (al > -0.01))
            r = S.sig * s
            if big is not None:
                r, e = r * (1 + 0.75 * big), e * (1 + 3.2 * big)
            self.E.stars(np.concatenate([np.stack([xa, ya, xb, yb, r], 1), S.rgb * (e * s * s)[:, None]], 1)[ok])
        if mk > 0.01:
            m = S.milky(t, x0, (y0 + y1) / 2, sc, W, H) * mk
            m = np.maximum(np.asarray(Image.fromarray(m.astype(np.float32)).resize((m.shape[1] * 12, m.shape[0] * 12), Image.BICUBIC))[:H, :W], 0)
            self.E.layer(np.stack([m * 0.085, m * 0.092, m * 0.108], -1), 0, 0)

    def skyline(self, t, c, p, op):
        """远处的城市。op 是整体透明度。"""
        if op <= 0.003:
            return
        E, C, W = self.E, self.city, self.W
        if T3 < t < 29.4:                 # 天边的楼也不跟着换机位
            c = self.cam(t, *self.L["rider"])
        cx, cy, cz, f, px, py, yg = c
        b = C.b
        q = f / (cz - b[:, 3])
        o = np.empty((len(b), 6), np.float32)
        o[:, 0], o[:, 1] = px + (b[:, 0] - cx) * q, px + (b[:, 1] - cx) * q
        o[:, 2], o[:, 3] = py - (b[:, 2] - cy) * q, py + (cy + 2) * q
        o[:, 4], o[:, 5] = 5.0 * self.s, (0.62 + 0.10 * b[:, 4]) * op
        E.boxes(o[(o[:, 1] > -30) & (o[:, 0] < W + 30)], np.array([p["s2r"] + .15 * p["s0r"], p["s2g"] + .12 * p["s0g"], p["s2b"] + .10 * p["s0b"]]) * 0.75)
        a, m = C.a, float(CLOCK(t))
        on = np.clip((m - a[:, 4]) / 3 + .5, 0, 1) * np.clip((a[:, 5] - m) / 3 + .5, 0, 1) + np.clip((m - a[:, 6]) / 2 + .5, 0, 1) * (a[:, 5] < 4000)
        q = f / (cz - a[:, 2])
        X, Y, I = px + (a[:, 0] - cx) * q, py - (a[:, 1] - cy) * q, a[:, 7] * on * op
        ok = (I > 0.004) & (X > -40) & (X < W + 40)
        if ok.any():
            E.bokeh(np.stack([X, Y, 0.150 * self.f / (cz - a[:, 2]) * (0.70 + a[:, 3] * 0.45), I * a[:, 8], I * a[:, 9], I * a[:, 10]], 1)[ok], float(py), 3.2)

    # ------------------------------------------------ 第三、四句：光点落成星星，星星落成日子
    def _targets(self):
        """给每个音挑一颗亮星，给每一天挑一颗星。左右次序不变，飞的时候不打结。"""
        s, S = self.s, self.sky
        y = self.horizon
        X, Y, Z, al = S.place(22.0, self.L["sky"][0] * s, y(22.0), self.L["sky"][1] * s)
        lo = 520 * s if self.v else 120 * s
        ok = (Z > 0) & (al > 0.12) & (X > 40 * s) & (X < self.W - 40 * s if self.v else X < 1290 * s) & (Y > lo)
        i = np.flatnonzero(ok)
        i = i[np.argsort(S.mag[i])][:len(NOTES)]
        must = [S.name[k] for k in ("参宿四", "参宿五", "参宿三", "参宿二", "参宿一", "参宿六", "参宿七", "天狼星")]
        i = np.array(must + [q for q in i if q not in must][:len(NOTES) - len(must)])
        self.star = i[np.argsort(X[i])]
        nx = PTS[[q[2] for q in NOTES], 0]
        o = np.argsort(np.argsort(nx, kind="stable"), kind="stable")
        self.star = self.star[o]                              # 第 n 个音 → 第几颗星
        self.big = np.zeros(len(S.v))
        self.big[self.star] = 0.7
        self.big[[S.name[k] for k in STAR if k not in ("觜宿一", "昴星团")]] = 1.0
        r = np.random.default_rng(366)
        self.lift = T3 + 0.05 + 0.5 * np.arange(len(NOTES)) / len(NOTES)
        self.land = np.round((T_LAND + 1.35 * np.arange(len(NOTES)) / (len(NOTES) - 1)) / 0.075) * 0.075
        X, Y, Z, al = S.place(T4, self.L["sky"][0] * s, y(T4), self.L["sky"][1] * s)
        ok = np.flatnonzero((Z > 0) & (al > 0.02) & (X > 0) & (X < self.W) & (Y > 0) & (Y < self.H))
        below = Y[ok] > self.H * (0.66 if self.v else 0.78)
        ok = ok[np.lexsort((S.mag[ok], below))][:len(SH._raw)]          # 先挑曲线上方的亮星，都往下落才好看
        assert len(ok) == len(SH._raw), len(ok)
        self.day = ok[np.argsort(X[ok])]                      # 第 d 天 → 第几颗星
        n = len(self.day)
        self.fall0 = T4 + 0.95 * np.arange(n) / n + r.uniform(0, 0.12, n)
        self.fall1 = self.fall0 + r.uniform(0.62, 0.78, n)
        i0, i1 = IDX["valley_top"], IDX["valley_end"]
        dx = PTS[i0, 0] + (PTS[i1, 0] - PTS[i0, 0]) * np.arange(n) / (n - 1)
        self.dayx, self.dayh = dx, np.interp(dx, PTS[i0:i1 + 1, 0], PTS[i0:i1 + 1, 1])

    def rising(self, t0, t1, t, c):
        """音符光点：先贴在轮廓上，再飞上天。"""
        s, S = self.s, self.sky
        if t < T_PEN0 or t > T_LAND + 3.2:
            return
        rows = []
        p = shape(t)
        sky = [S.place(q, self.L["sky"][0] * s, self.horizon(q), self.L["sky"][1] * s) for q in (t0, t1)] if t > T3 else None
        for n, (tn, m, j, v) in enumerate(NOTES):
            if t < tn:
                continue
            x, y = self.px(c, p[j, 0], p[j, 1])
            I = 1.5 + 9 * math.exp(-(t - tn) / 0.10)
            if t > T_PLAY0:
                I += 5 * math.exp(-abs(t - (T_PLAY0 + (T_PLAY1 - T_PLAY0) * (PTS[j, 0] - 4.6) / 1.5)) / 0.08)
            q = []
            for w in (0, 1):
                tt = (t0, t1)[w]
                e = float(sm(self.lift[n], self.land[n], tt)) if t > T3 else 0.0
                if e > 0:
                    X, Y = sky[w][0][self.star[n]], sky[w][1][self.star[n]]
                    # 起飞点留在原地，不随地面沉下去
                    x0, y0 = self.px(self.flat(T3), p[j, 0], p[j, 1])
                    b = math.sin(math.pi * e) * 70 * s * (1 if n % 2 else -1)
                    q.append((x0 + (X - x0) * e + b, y0 + (Y - y0) * e))
                else:
                    q.append((x, y))
            if t > self.land[n]:
                I = (S.flux[self.star[n]] * 0.4 + 5.0) * math.exp(-(t - self.land[n]) / 0.22)
                if I < 0.02:
                    continue
            rows.append(self.dot(*q[0], *q[1], r=3.0, I=I, col=(1.0, 0.78, 0.48)))
        if rows:
            self.E.stars(np.array(rows, np.float32))

    def names(self, t, y0):
        """猎户座、冬季大三角：先连线，再报名字。"""
        E, s, S = self.E, self.s, self.sky
        if t < T_NAMES - 0.1 or t > T4 + 0.5:
            return
        X, Y, _, _ = S.place(t, self.L["sky"][0] * s, y0, self.L["sky"][1] * s)
        at = lambda k: (float(X[S.name[k]]), float(Y[S.name[k]]))
        out = 1 - float(sm(T4 - 0.35, T4 + 0.1, t))
        rows = []
        for group, ta, dt, I, col in ((ORION, T_NAMES, 0.10, 0.62, (1.0, .74, .44)), (TRIANGLE, 24.0, 0.16, 0.22, (.62, .78, 1.0))):
            for i, e in enumerate(group):
                u = float(sm(ta + dt * i, ta + dt * i + 0.32, t))
                if u <= 0:
                    continue
                (xa, ya), (xb, yb) = map(at, e.split())
                d = math.hypot(xb - xa, yb - ya)
                g = 13 * s / d                       # 两头让开星点
                a0, a1 = g, g + (1 - 2 * g) * u
                P = lambda q: (xa + (xb - xa) * q, ya + (yb - ya) * q)
                if group is ORION:
                    rows.append(self.dot(*P(a0), *P(a1), r=0.85, I=I * out, col=col))
                else:
                    n = int(d / (15 * s))
                    rows += [self.dot(*P(a0 + (1 - 2 * g) * (k + .3) / n), *P(a0 + (1 - 2 * g) * (k + .7) / n), r=0.8, I=I * 1.6 * out, col=col) for k in range(int(n * u))]
        if rows:
            E.stars(np.array(rows, np.float32))
        lab = [("参宿四", T_NAMES + 0.9, -16, -14, "r", 28), ("参宿七", T_NAMES + 1.05, 6, 44, "c", 28), ("天狼星", 24.3, 22, 36, "l", 36), ("南河三", 24.6, 4, -22, "l" if self.v else "c", 28),
               ("毕宿五", 25.2, 0, -20, "c", 28), ("五车二", 25.35, 0, -20, "c", 28)]
        for k, ta, dx, dy, al, sz in lab:
            x, y = at(k)
            if 60 * s < x < (900 if self.v else 1240) * s and y > (500 if self.v else 240) * s:
                put(E, k, "kai", int(sz * s), x + dx * s, y + dy * s, t, ta, T4 - 0.3, NIGHT if k == "天狼星" else DIM, align=al, hot=2, cps=20)
        x, y = at("觜宿一") if self.v else at("参宿二")
        put(E, "猎户座", "kaib", int(54 * s), x + (6 if self.v else 92) * s, y + (-34 if self.v else 16) * s, t, T_NAMES + 0.45, T4 - 0.3, AMBER, align="c" if self.v else "l", hot=5, cps=9)
        x, y = at("天狼星")
        x2, y2 = at("南河三")
        x3, y3 = at("参宿四")
        put(E, "冬季大三角", "kai", int(30 * s), (x + x2 + x3) / 3, (y + y2 + y3) / 3 + 10 * s, t, 24.6, T4 - 0.3, (.42, .55, .78), align="c", hot=0, cps=16)

    def falling(self, t0, t1, t):
        """366 颗星各落到自己那一天。"""
        s, S = self.s, self.sky
        if not T4 - 0.01 < t < T5 + 0.6:
            return
        pos = []
        for tt in (t0, t1):
            x1, y1 = self.px(self.flat(tt), self.dayx, self.dayh)
            u = np.clip((tt - self.fall0) / (self.fall1 - self.fall0), 0, 1)
            e, g = u * u * (3 - 2 * u), u ** 2.4
            x0, y0 = S.place(T4, self.L["sky"][0] * s, self.horizon(T4), self.L["sky"][1] * s)[:2]
            pos.append((x0[self.day] * (1 - e) + x1 * e, y0[self.day] * (1 - g) + y1 * g))
        (xa, ya), (xb, yb) = pos
        fly = t < self.fall1
        g = self.big[self.day]
        a = S.flux[self.day] * 2.5 * s * s * (1 + 3.2 * g)
        r0 = S.sig[self.day] * s * (1 + 0.75 * g)
        r = np.where(fly, r0 + 0.5 * s, 1.25 * s)
        L = np.hypot(xb - xa, yb - ya)
        I = np.where(fly, a / (6.28 * r * r) + 0.7, 0.42 + 5 * np.exp(-np.maximum(0, t - self.fall1) / 0.16))
        done = np.arange(len(self.day)) < day_len(t) - 0.5 if t > T_DN0 else np.zeros(len(self.day), bool)
        I = np.where(done & (t < T5), I * 0.35, I) * (1 - float(sm(T5 - 0.1, T5 + 0.5, t)))
        g = I * (6.2832 * r * r + L * r * 2.5066)
        w = np.where(fly, 1.0, 0.0)[:, None]
        col = S.rgb[self.day] * w + np.array([1.0, 0.76, 0.44]) * (1 - w)
        self.E.stars(np.concatenate([np.stack([xa, ya, xb, yb, r], 1), col * g[:, None]], 1).astype(np.float32))

    def calendar(self, t, c):
        """昼长曲线的标注与跟着笔走的读数。"""
        E, s = self.E, self.s
        if t < T_DN0 - 0.4 or t > T5 + 0.6:
            return
        end = T5 - 0.15
        X, Y = self.px(c, self.dayx, self.dayh)
        b = int(np.argmin(SH._raw))
        put(E, "夏至 15 小时", "kai", int(30 * s), X[0] - 2 * s, Y[0] - 26 * s, t, T_DN0 - 0.3, end, NIGHT, hot=3)
        put(E, "冬至", "kaib", int(46 * s), X[b], Y[b] - 112 * s, t, T_DN1, end, AMBER, align="c", hot=6)
        put(E, "9 小时 20 分", "kai", int(30 * s), X[b], Y[b] - 66 * s, t, T_DN1 + 0.2, end, NIGHT, align="c", hot=3, cps=30)
        put(E, "夏至", "kai", int(30 * s), X[-1] + 2 * s, Y[-1] - 26 * s, t, T_UP1 - 0.05, end, NIGHT, align="r", hot=3)
        if t < T_DN0 - 0.05:
            return
        rows, d0, now = [], date(2026, 6, 21), day_len(t)
        for q in range(12):
            m = (6 + q) % 12 + 1
            i = (date(2026 + (m < 7), m, 1) - d0).days
            ti = np.interp(i, [0, b, b + 1, len(X) - 1], [T_DN0, T_DN1, T_UP0, T_UP1])
            if now >= i:
                k = (0.13 + 0.9 * math.exp(-(t - ti) / 0.18)) * (1 - float(sm(end, end + 0.3, t)))
                rows.append(self.dot(X[i], Y[i] + 6 * s, X[i], c[6] + 16 * s, r=0.8, I=k, col=(.72, .84, 1.0)))
            put(E, f"{m}", "kai", int(26 * s), X[i], c[6] + 46 * s, t, ti, end, DIM, align="c", hot=3)
        if rows:
            E.stars(np.array(rows, np.float32))
        put(E, "月", "kai", int(26 * s), X[-1] + 2 * s, c[6] + 46 * s, t, T_DN0, end, DIM, align="r", hot=0)
        n = int(round(day_len(t)))
        d = date(2026, 6, 21) + timedelta(days=n)
        m = int(round(SH._raw[n] / 60))
        x, y = (q * s for q in self.L["read"])
        op = float(sm(T_DN0 - 0.05, T_DN0 + 0.2, t) * (1 - sm(end, end + 0.3, t)))
        self.still(f"{d.month} 月 {d.day} 日", "kai", int(36 * s), x + 2 * s, y - 104 * s, DIM, op)
        for w, f, z, col in ((str(m // 60), "num", 104, NIGHT), (" 小时 ", "kai", 34, DIM), (f"{m % 60:02d}", "num", 104, NIGHT), (" 分", "kai", 34, DIM)):
            x = self.still(w, f, int(z * s), x, y, col, op)

    def still(self, text, name, size, x, y, col, op):
        """不带点亮动画的一行字，数字等宽。返回右端。"""
        dw = SH.font(name, size).getlength("0")
        for ch in text:
            a, tm, adv, pad, base = SH.glyph(ch, name, size)
            w = dw if ch.isdigit() else adv
            if ch != " ":
                self.E.glyph(a, tm, round(x - pad + (w - adv) / 2), round(y - base), 1.0, op, col, 0.0)
            x += w
        return x

    # ------------------------------------------------ 第五句：点与代码
    def _code(self):
        x, y, z, lh, cols = self.L["code"]
        s = self.s
        self.code = [((x + col * z / 2) * s, (y + row * lh) * s, w, k) for row, col, w, k in listing(cols)]
        self.tags = self._tags(int(z * s))

    def _tags(self, z):
        """给控制点的坐标找落脚处：互不遮挡，也不压住别的点。返回 {第几个点: 偏移}，排不下的等起飞时再现身。

        每个点有八个候选位置。每次挑冲突最少的一个放下，再划掉和它冲突的，剩下的接着挑。
        """
        s, f = self.s, SH.font("code", z)
        X, Y = self.px(self.flat(T_NUM), CTRL[:, 0], CTRL[:, 1])
        spots, own = [], []
        for w, k in ((w, k) for _, _, w, k in self.code if k is not None):
            tw = f.getlength(w)
            for dx in (11 * s, -tw - 11 * s):
                for dy in (-0.30 * z, 1.05 * z, -1.55 * z, 0.38 * z):
                    x, y = X[k] + dx, Y[k] + dy
                    b = (x - 0.3 * z, y - 0.95 * z, x + tw + 0.3 * z, y + 0.30 * z)
                    hit = (X > b[0]) & (X < b[2]) & (Y > b[1]) & (Y < b[3])
                    if b[0] > 24 * s and b[2] < self.W - 24 * s and not hit.any():
                        spots.append((*b, dx, dy))
                        own.append(k)
        B, own = np.array(spots), np.array(own)
        M = (B[:, None, 0] < B[None, :, 2]) & (B[:, None, 2] > B[None, :, 0]) & (B[:, None, 1] < B[None, :, 3]) & (B[:, None, 3] > B[None, :, 1])
        M |= own[:, None] == own[None]
        out, free = {}, np.ones(len(B), bool)
        while free.any():
            i = int(np.argmin(np.where(free, (M & free).sum(1), 1 << 30)))
            out[int(own[i])] = B[i, 4:]
            free &= ~M[i]
        return out

    def points(self, t):
        """控制点亮起，报出坐标，再飞回源代码里自己的位置。"""
        E, s = self.E, self.s
        if t < T_DOTS or t > T6 + 0.35:
            return
        c = self.flat(min(t, T6 - 0.01))
        X, Y = self.px(c, CTRL[:, 0], CTRL[:, 1])
        n = len(CTRL)
        born = T_DOTS + 0.42 * np.arange(n) / n
        gone = 1 - float(sm(T_FLY + 0.15, T_FLY + 0.55, t))
        rows = [self.dot(X[i], Y[i], r=3.0, I=(0.95 + 5 * math.exp(-(t - born[i]) / 0.10)) * gone) for i in range(n) if t > born[i] and gone > 0]
        if rows:
            E.stars(np.array(rows, np.float32))
        if t < T_NUM:
            return
        z = int(self.L["code"][2] * s)
        away = 1 - float(sm(T6 - 0.12, T6 + 0.18, t))
        k0 = 0
        for x, y, w, k in self.code:
            if k is None:
                a = T_FLY + 0.28 + 0.20 * (y / self.H) + 0.10 * ((k0 * 7919) % 13) / 13
                op = float(sm(a, a + 0.18, t)) * away
                k0 += 1
                col, op = (AMBER, op) if w.lstrip().startswith(("#", '"""')) or ord(w.strip()[0]) > 0x2E80 else (DIM, op * 0.72)
            else:
                a = T_NUM + 0.40 * k / n
                if t < a:
                    continue
                u = float(sm5(T_FLY + 0.12 * k / n, T_FLY + 0.42 + 0.12 * k / n, t))
                dx, dy = self.tags.get(k, (8 * s, -7 * s))
                x0, y0 = X[k] + dx, Y[k] + dy
                x, y = x0 + (x - x0) * u, y0 + (y - y0) * u
                op, col = (min(1.0, (t - a) / 0.08) if k in self.tags else float(sm(0.35, 0.85, u))) * away, tuple(np.array(NIGHT) * (0.75 + 1.2 * math.exp(-(t - a) / 0.12) + 0.7 * math.sin(math.pi * u)))
            if op > 0.003:
                self.still(w, "code", z, x, y, col, op)

    def layers(self, t):
        """拆下来的清单。"""
        x, y, lh, al = self.L["layer"]
        s, E = self.s, self.E
        for i, (a, b) in enumerate(LAYERS):
            ti = T_STRIP + BEAT * i
            b = b.format(flakes=int(FLAKES(T_FULL) * (1 if self.v else 1.35)))
            w = SH.text_w(b, "kai", int(32 * s), 32 * s * 0.045)
            yy = (y + lh * i) * s
            end = T_NUM - 0.1
            if al == "r":
                put(E, b, "kai", int(32 * s), x * s, yy, t, ti, end, DIM, align="r", hot=2, cps=40)
                put(E, a, "kaib", int(34 * s), x * s - w - 18 * s, yy, t, ti, end, NIGHT, align="r", hot=5, cps=40)
            else:
                put(E, a, "kaib", int(34 * s), x * s, yy, t, ti, end, NIGHT, hot=5, cps=40)
                put(E, b, "kai", int(32 * s), (x + 92) * s, yy, t, ti, end, DIM, hot=2, cps=40)

    # ------------------------------------------------ 文字
    def titles(self, t):
        E, s, L = self.E, self.s, self.L
        x, y, z, lh = L["big"]
        sx, sy, sz = L["sub"]

        def say(t0, t1, a, b=None):
            rows = [a + b] if b and self.v else [a, b] if b else [a]
            tt = t0
            for i, r in enumerate(rows):
                put(E, r, "kaib", int(z * s), x * s, (y + lh * i) * s, t, tt, t1, cps=17)
                tt += len(r) / 17 + 0.1

        def sub(t0, t1, a, col=AMBER):
            put(E, a, "kai", int(sz * s), sx * s, sy * s, t, t0, t1, col, cps=22, hot=3)
        say(T1 + 0.1, T2 - 0.3, "这只是一根线。")
        sub(T_TAUT + 0.25, T2 - 0.3, "从头到尾，没有断过。")
        say(T2 + 0.1, T3 - 0.3, "有一段琴声，", "是它自己弹的。")
        sub(T_PEN0 + 0.9, T3 - 0.3, "笔尖多高，音就多高。")
        say(T3 + 0.1, T4 - 0.3, "星星，", "是北京今晚的星星。")
        sub(T_NAMES + 0.6, T4 - 0.3, "零点，朝南抬头，就能对上。")
        say(T4 + 0.1, T5 - 0.3, "这道坡，", "是北京一年的白天。")
        sub(T_DN0 - 0.3, T5 - 0.3, "一天一个点，366 个。")
        say(T5 + 0.1, T6 - 0.3, "没有用过", "一张图片。")
        sub(T_DOTS + 0.2, T_FLY - 0.1, "拆到最后，是 84 个点。")
        sub(T_FLY + 0.25, T6 - 0.3, "和写下它们的代码。")
        say(T6 + 0.1, T7 - 0.35, "这些人，", "都是真的。")
        # 左上角：第几句、六颗珠子
        op = float(bump(T1, T1 + 0.3, T7 + 0.3, T7 + 0.8, t))
        if op > 0:
            n = min(5, int(np.searchsorted([T2, T3, T4, T5, T6], t, "right")))
            hx, hy = L["hdr"][0] * s, L["hdr"][1] * s
            x1 = self.still(str(n + 1), "num", int(92 * s), hx - 3 * s, hy, NIGHT, op) + 22 * s
            self.still("六句话，一句是假的", "kai", int(36 * s), x1, hy - 36 * s, DIM, op)
            rows = []
            for i in range(6):
                on = i <= n
                pop = 5 * math.exp(-(t - (T1, T2, T3, T4, T5, T6)[i]) / 0.15) if on and t > (T1, T2, T3, T4, T5, T6)[i] else 0
                if i == 5 and on:              # 第六颗接触不良，和它走调的提示音是一回事
                    pop *= FLICK[int((t - T6) * 15) % len(FLICK)]
                    op6 = op * (FLICK[int((t - T6) * 15) % len(FLICK)] if t < T6 + 3.0 else 1)
                rows.append(self.dot(x1 + (8 + 33 * i) * s, hy - 8 * s, r=4.6, I=((1.5 if i == n else 0.7) if on else 0.10) * (op6 if i == 5 and on else op) + pop, col=(1, .70, .36) if on else (.7, .8, 1.0)))
            E.stars(np.array(rows, np.float32))
        # 开头标明制作方式
        cr = self.W - (92 if self.v else 118) * s
        for t0, t1, lead in ((0, T1 - 0.2, 1), (T_BACK, 999, 0)):
            for i, w in enumerate(("本片由 AI 编写代码生成", "无视频模型 · 无图片素材")):
                put(E, w, "kail", int(31 * s), cr, (hy0(L) + 44 * i) * s, t + lead, t0, t1, DIM, align="r", hot=0, cps=60)

    def center(self, t):
        """圆环中间的字：开场、揭晓、六个人、最后一问。"""
        E, s = self.E, self.s
        rx, ry, _ = (q * s for q in self.L["ring"])
        op = float(max(1 - sm(T1 - 0.1, T1 + 0.5, t), sm(T7 - 0.1, T7 + 0.3, t)))
        if op > 0:
            E.shade(rx, ry + 6 * s, 262 * s, 150 * s, 0.70 * op)
        c = lambda a, f, z, y, t0, t1, col=NIGHT, **k: put(E, a, f, int(z * s), rx, ry + y * s, t, t0, t1, col, align="c", **k)
        # 第一帧就要亮着：片尾先把它点亮，循环回来接着亮
        lead = 1.0 if t < T1 else 0.0
        for t0, t1 in ((-1.0, 1.05), (T_BACK - 0.15, 999)):
            put(E, "我是 AI。", "kaib", int(92 * s), rx, ry + 18 * s, t, t0, t1, align="c", cps=24, hot=3 if not lead else 0, out=0.25)
            put(E, "Claude Opus 5.6", "kai", int(31 * s), rx, ry + 76 * s, t, t0, t1, DIM, align="c", cps=60, hot=0, out=0.25)
        c("下面六句话，", "kaib", 66, -20, 1.25, T1 - 0.25, cps=17)
        c("有一句是假的。", "kaib", 66, 70, 1.80, T1 - 0.25, AMBER, cps=17)
        c("假的是第六句。", "kaib", 68, 24, T7 + 0.05, T_MADE - 0.25, cps=12, out=0.30)
        c("他们是我编的。", "kaib", 68, 24, T_MADE + 0.05, T_MET - 0.25, cps=12, out=0.30)
        c("可你一定见过", "kaib", 58, 22, T_MET + 0.05, T_WHO - 0.24, cps=14, out=0.26)
        for i, (nm, *_) in enumerate(PEOPLE):
            a = T_WHO + BEAT * i
            c(nm, "kaib", 58, 22, a + 0.01, a + BEAT - 0.13 if i < 5 else T_ASK - 0.15, cps=120, dur=0.12, out=0.15, hot=4)
        c("你是哪一个？", "kaib", 76, 26, T_ASK + 0.08, T_BACK - 0.50, cps=9, hot=5)

    # ------------------------------------------------ 圆环
    def draw_ring(self, t, t0, t1):
        E, s = self.E, self.s
        (a, k0), (b, k1), (c, k) = (self.ring(q) for q in (t0, t1, t))
        r0, r1, r = (spin(q, self.th0) for q in (t0, t1, t))
        mv = abs(r1 - r0) * 4.6 * c[3] / c[2] + abs(a[3] / a[2] - b[3] / b[2]) * 5 + abs(k1 - k0) * S_END * 2.5 * a[3] / a[2] + math.hypot(a[4] - b[4], a[6] - b[6])
        p = self.par(t, a, b, c, (k0, k1, k), (r0, r1), nsub=int(np.clip(mv / (1.6 * s), 6, 30)))
        st = self.body(t)
        I = st[:, 3]
        back = math.exp(-(t - T6) / 0.35) if t >= T6 else 0.0
        if t >= T6:                       # 一切都回来
            p["expo"] = 1 + 0.9 * back
            I *= 1 + 1.6 * back
            p["ground"] = float(sm(T6 - 0.05, T6 + 0.25, t))
        if t > T_WHO - 0.3:               # 点到谁，谁亮
            g = np.full(N, 1.0)
            dim = 0.56 * float(bump(T_WHO - 0.2, T_WHO + 0.05, T_ASK - 0.1, T_ASK + 0.5, t))
            g -= dim
            for i, (_, q0, q1, _) in enumerate(PEOPLE):
                ta = T_WHO + BEAT * i
                e = float(sm(ta - 0.06, ta + 0.04, t)) * (0.50 + 2.4 * math.exp(-max(0, t - ta) / 0.50)) * (1 - float(sm(T_ASK, T_ASK + 0.8, t)))
                w = slice(IDX[q0], IDX[q1] if q1 in IDX and q1 != "end" else N)
                g[w] += e
                st[w, 4] += 0.35 * min(1.0, e)
            I *= g
        E_l = [(PTS[-1, 0], PTS[-1, 1] + 0.03, 0.0, 5.0)]
        cut = 0.0
        if t < T6:                        # 线从开头被抽走：倒过来喂给引擎，笔尖就是抽线点
            cut = pulled(t)
            st = st[::-1].copy()
            p["tip0"], p["tip1"] = LEN - pulled(t0), LEN - pulled(t1)
            p["ground"] = 1 - float(sm(T_PULL0 - 0.2, T_PULL0 + 1.7, t))
            if t > T_PULL1 - 0.4:
                E_l = []
        E.begin(p, np.ascontiguousarray(st), STEP, E_l)
        E.sky()
        hz = [self.horizon(q if t < T6 else 0.0) for q in (t0, t1)]
        self.heavens(t0, t1, t, hz[0], hz[1], float(STARS(t)), float(MILKY(t)), True)
        if t >= T6 and k < KMAX * 0.5:
            self.skyline(T6 - 0.01, self.flat(T6 - 0.01), p, 1 - float(sm(0.0, KMAX * 0.35, k)))
        if p["ground"] > 0:
            E.ground()
        if cut < LEN - 0.05:
            E.line()
        lamp = self.bend(PTS[-1, 0], PTS[-1, 1] + 0.03, k, r)
        x, y = self.px(c, *lamp)
        z = (c[3] / c[2] / (440 * s)) ** 0.7
        if cut < LEN - 1.0:
            pul = 1 + 0.5 * math.exp(-(t % (2 * BEAT)) / 0.25)
            E.corona(x, y, 5 * s * z, 74 * s * z, lin("#FFB060", 1.2 * pul), 1.0)
            E.corona(x, y, 7 * s * z, 5 * s * z, lin("#FFE2B0", 8 * pul), 1.0)
        if T_PULL0 <= t < T6:
            self.thread(t0, t1, t, p, c)
        if t > T_ASK - 0.1:
            self.numbers(t, c, r)
        if t > T_WHO:
            self.roll(t)
        self.center(t)
        self.titles(t)
        return E.finish()

    def pull_point(self, t):
        """抽线点在屏幕上的位置。"""
        c, k = self.ring(min(t, T_PULL1))
        q = shape(t)[min(N - 1, int(pulled(t) / STEP))]
        return self.px(c, *self.bend(q[0], q[1], k, spin(t, self.th0)))

    def thread(self, t0, t1, t, p, c):
        """抽出来的那一段：从圆环绷到画外。线身上的亮斑跟着线一起走。"""
        E, s = self.E, self.s
        k = c[3] / c[2]
        a = pulled(t)
        x0, y0 = self.pull_point(t)
        dx, dy = self.anchor[0] - x0, self.anchor[1] - y0
        d = math.hypot(dx, dy)
        u = min(d + 40 * s, a * k)
        n = max(8, int(u / (3 * s)))
        q = np.linspace(0, u, n)
        ar = a - q / k                                   # 这一点原来在线上的哪里
        v = (pulled(t1) - pulled(t0))
        I = np.full(n, 0.78)
        T = np.full(n, 0.30)
        for g, sg, am in GLINT:
            w = math.hypot(sg, v * 0.45)
            I += am * sg / w * np.exp(-((ar - g) / w) ** 2)
            T += 0.5 * np.exp(-((ar - g) / w) ** 2)
        P = np.zeros((n, 6), np.float32)
        X, Y = x0 + dx / d * q, y0 + dy / d * q
        P[:, 0], P[:, 1] = c[0] + (X - c[4]) / k, c[1] - (Y - c[5]) / k
        P[:, 3], P[:, 4], P[:, 5] = I, np.clip(T, 0, 1), 1.0
        z = dict(p, k0=0, k1=0, rot0=0, rot1=0, refl=0, nsub=1, tip0=1e6, tip1=1e6)
        E.begin(z, P, STEP, [])
        E.line()
        self.pen(x0, y0, 0.55)
        if u < d:
            self.pen(X[-1], Y[-1], 0.8)

    def numbers(self, t, c, r):
        """给六个人标上号码，方便认领。"""
        E, s = self.E, self.s
        for i, (*_, q) in enumerate(PEOPLE):
            x, y = self.px(c, *self.bend(q, -0.46, KMAX, r))
            ta = T_ASK + 0.25 + 0.09 * i
            E.shade(x, y, 40 * s, 40 * s, 0.82 * float(bump(ta - 0.1, ta + 0.2, T_BACK - 0.45, T_BACK - 0.1, t)))
            put(E, str(i + 1), "kaib", int(62 * s), x, y + 21 * s, t, ta, T_BACK - 0.50, AMBER, align="c", hot=8)

    def roll(self, t):
        """每个人亮过以后留在名单里：先是一颗珠子，提问时珠子变成号码。"""
        E, s = self.E, self.s
        z, at = self.L["roll"]
        rows = []
        for i, (nm, *_) in enumerate(PEOPLE):
            (x, y), a, b = at[i], T_WHO + BEAT * i + 0.06, T_ASK + 0.25 + 0.09 * i
            if a < t < b + 0.2:
                rows.append(self.dot((x + 0.32 * z) * s, (y - 0.34 * z) * s, r=4.6, I=(0.9 + 5 * math.exp(-(t - a) / 0.15)) * (1 - float(sm(b - 0.02, b + 0.12, t))), col=(1, .70, .36)))
            put(E, nm, "kai", int(z * s), (x + 1.15 * z) * s, y * s, t, a, T_BACK - 0.50, cps=60, hot=4)
            put(E, str(i + 1), "kaib", int(1.18 * z * s), (x + 0.32 * z) * s, (y + 0.05 * z) * s, t, b, T_BACK - 0.50, AMBER, align="c", hot=8)
        if rows:
            E.stars(np.array(rows, np.float32))

    # ------------------------------------------------ 平地
    def string(self, t, ph=0.0):
        """绷紧的弦（世界坐标折线）。ph 是振动相位。"""
        s = self.s
        c = self.flat(t)
        k = c[3] / c[2]
        if t < T_TAUT:                                  # 线尾离开线轴，甩到右边
            bx, by = self.pull_point(T_PULL1)
            e = max(0.0, (t - T_PULL1) / (T_TAUT - T_PULL1)) ** 1.8
            bx, by = bx + (self.W + 80 * s - bx) * e, by + (self.anchor[1] - by) * e
        else:
            bx, by = self.W + 80 * s, self.anchor[1]
        n = 420
        u = np.linspace(0, 1, n)
        X, Y = self.anchor[0] + (bx - self.anchor[0]) * u, self.anchor[1] + (by - self.anchor[1]) * u
        if t >= T_TAUT:
            A = 58 * s * math.exp(-(t - T_TAUT) / 0.62)
            Y = Y - A * (0.86 * np.sin(np.pi * u) * math.cos(ph) + 0.30 * np.sin(2 * np.pi * u) * math.cos(2 * ph + 0.6) + 0.14 * np.sin(3 * np.pi * u) * math.cos(3 * ph + 1.1))
        P = np.zeros((n, 6), np.float32)
        P[:, 0], P[:, 1] = c[0] + (X - c[4]) / k, c[1] - (Y - c[5]) / k
        P[:, 3], P[:, 4], P[:, 5] = 0.95 + 2.2 * math.exp(-max(0, t - T_TAUT) / 0.4) * (t >= T_TAUT), 0.30, 1.0
        if t < T_TAUT:                                  # 甩开的线尾越往后越淡，扫出来的扇面才不会有硬边
            P[:, 3] *= 1 - (1 - e) * np.clip(u, 0, 1) ** 1.5
        return P

    def ride(self, t):
        """一条完整的线：左边接琴键的弦、笔尖、已经画好的骑手、右边的地面。"""
        c = self.flat(t)
        k = c[3] / c[2]
        a = rider_arc(t)
        j0, j1 = min(N - 1, int(a / STEP) + 1), IDX["student"]
        st = self.body(t)[j0:j1 + 1]
        raw = shape(t)
        g = np.clip((a - ARC[j0 - 1]) / STEP, 0, 1)
        P0 = raw[j0 - 1, :2] * (1 - g) + raw[j0, :2] * g
        d = ARC[j0:j1 + 1] - a
        run = 1 - float(sm(T_PEN1, T_PEN1 + 0.4, t))
        st[:, 3] *= 1 + 2.4 * np.exp(-d / 0.5) * run
        st[:, 4] += 0.7 * np.exp(-d / 0.9) * run
        if t > T_PLAY0 - 0.1:                          # 整条轮廓快放一遍
            q = _RA0 + (_RA1 - _RA0) * (t - T_PLAY0) / (T_PLAY1 - T_PLAY0)
            st[:, 3] *= 1 + 4.0 * np.exp(-((ARC[j0:j1 + 1] - q) / 0.55) ** 2)
        xl, xr = c[0] - (c[4] + 80 * self.s) / k, c[0] + (self.W + 80 * self.s - c[4]) / k
        n0, n1 = max(4, int((P0[0] - xl) / 0.02)), max(4, int((xr - PTS[j1, 0]) / 0.02))
        L, R = np.zeros((n0, 6), np.float32), np.zeros((n1, 6), np.float32)
        L[:, 0], L[:, 1] = np.linspace(xl, P0[0], n0), P0[1]
        L[:, 3], L[:, 4], L[:, 5] = 0.62, 0.32, 1.0
        R[:, 0] = np.linspace(PTS[j1, 0], xr, n1)
        R[:, 3], R[:, 4], R[:, 5] = 0.80, 0.24, 1.0
        out = np.concatenate([L, st, R])
        out[:, 3] *= 1 - 0.55 * float(sm(T3, T3 + 0.8, t)) - 0.45 * float(sm(T3 + 0.7, T3 + 1.85, t))
        return np.ascontiguousarray(out), P0

    def trace(self, t):
        """昼长曲线和房子：从夏至一路画到门口那盏灯。"""
        a = pen_arc(t)
        i0, j = IDX["valley_top"], min(N, int(a / STEP) + 1)
        st = self.body(t)[i0:max(j, i0 + 2)]
        d = a - ARC[i0:max(j, i0 + 2)]
        run = 1 - float(sm(T_FULL, T_FULL + 0.5, t))
        st[:, 3] *= 1 + (2.4 * np.exp(-d / 0.5) + 0.5 * np.exp(-d / 2.5)) * run
        st[:, 4] += 0.7 * np.exp(-d / 0.9) * run
        st[:, 3] *= 1 - float(sm(T_DOTS, T_DOTS + 0.45, t))
        e, h = float(sm(T5 + 0.6, T_FULL, t)), ARC[IDX["home"]]          # 房子之前的那道坡淡出，留下的线全归那 84 个点管
        if e > 0:
            st[:, 3] *= 1 - e * (1 - sm(h - 0.5, h + 0.1, ARC[i0:max(j, i0 + 2)]))
        return np.ascontiguousarray(st), st[-1, :2].copy()

    def draw_flat(self, t, t0, t1):
        E, s = self.E, self.s
        a, b, c = self.flat(t0), self.flat(t1), self.flat(t)
        p = self.par(t, a, b, c)
        g = strip(5, t)
        p.update(ground=float(GROUND(t)), flakes=FLAKES(t) * (1 if self.v else 1.35), flakegain=1.05 * strip(0, t), bloom=0.115 * g, halo=0.20 * g)
        lights, tip, nsub, fn = [], None, 1, None
        if t < T_PEN0:
            fn = lambda tt, j, n: self.string(tt, 2 * math.pi * (j + .5) / n)
            nsub = 18 if t < T_TAUT else 32 if t < T_TAUT + 1.0 else 16 if t < T_TAUT + 2.6 else 1
        elif t < T3 + 1.9:
            fn = lambda tt, j, n: self.ride(tt)[0]
            nsub = 7 if t < T_PEN1 + 0.05 else 1
            tip = self.ride(t)[1]
        elif t >= T_DN0:
            fn = lambda tt, j, n: self.trace(tt)[0]
            nsub = 5 if t < T_FULL + 0.05 else 1
            tip = self.trace(t)[1]
        mid = fn(t, 0, 1) if fn else np.full((2, 6), -99, np.float32)
        if tip is not None and not T_PEN1 < t < T_DN0 and t < T_FULL:
            lights.append((tip[0], tip[1], 0.05, 2.4))
        lamp = float(sm(T_FULL - 0.05, T_FULL + 0.3, t))
        if lamp > 0:
            lights.append((PTS[-1, 0], PTS[-1, 1] + 0.03, 0.0, 9.0 * lamp))
        E.begin(p, mid, STEP, lights)
        E.sky()
        hide = np.ones(len(self.sky.v))
        if T3 < t < T4 + 2.5:                      # 有主的星星，等光点飞到才亮
            hide[self.star] = sm(self.land - 0.05, self.land + 0.10, t)
        if t >= T4:
            hide[self.day] *= t < self.fall0
        self.heavens(t0, t1, t, self.horizon(t0), self.horizon(t1), float(STARS(t)) * strip(3, t), float(MILKY(t)) * strip(3, t), False, hide, self.big if T3 < t < T4 + 2.5 else None)
        self.skyline(t, c, p, float(CITY(t)))
        if p["ground"] > 0:
            E.ground()
        if fn:
            for j in range(nsub):
                tt = t0 + (t1 - t0) * (j + 0.5) / nsub
                m = self.flat(tt)
                q = dict(p, nsub=1, refl=0, linegain=p["linegain"] / nsub)
                for w in (0, 1):
                    for n, v in zip(("x", "y", "z", "f", "px", "py"), m):
                        q[f"c{w}{n}"] = v
                E.begin(q, fn(tt, j, nsub), STEP, lights)
                E.line()
        if T_PEN0 - 0.6 < t < T3 + 2:
            self.play(t, c, tip)
        if tip is not None and T_PEN0 <= t < T_PEN1 + 0.4:
            self.pen(*self.px(c, *tip), 1 - float(sm(T_PEN1, T_PEN1 + 0.4, t)))
        if T_DN0 <= t < T_FULL:
            self.pen(*self.px(c, *tip))
        if lamp * g > 0:
            x, y = self.px(c, PTS[-1, 0], LN.LAMP_H + 0.03)
            pop = 1 + 1.6 * math.exp(-max(0, t - T_FULL - 0.05) / 0.25)
            E.corona(x, y, 5 * s, 74 * s, lin("#FFB060", 1.25 * lamp * pop * g), 1.0)
            E.corona(x, y, 7 * s, 5 * s, lin("#FFE2B0", 9 * lamp * pop * g), 1.0)
        self.rising(t0, t1, t, c)
        self.falling(t0, t1, t)
        E.begin(dict(p, refl=0), mid, STEP, lights)
        if p["flakes"] >= 1 and p["flakegain"] > 0:
            E.snow()
        self.names(t, self.horizon(t))
        self.calendar(t, c)
        if T_STRIP <= t < T6:
            self.layers(t)
        self.points(t)
        self.titles(t)
        return E.finish()

    def play(self, t, c, tip):
        """琴键，和压在键上的那根线。"""
        E, s = self.E, self.s
        op = float(sm(T_PEN0 - 0.55, T_PEN0, t) * (1 - sm(T3 - 0.1, T3 + 0.5, t)))
        lit = {}
        for tn, m, j, v in NOTES + REPLAY:
            if t >= tn:
                lit[m] = max(lit.get(m, 0), 1.9 * math.exp(-(t - tn) / 0.20))
        self.keys.draw(E, op, lit)
        if tip is not None and op > 0:
            k = c[3] / c[2]
            y = self.px(c, *tip)[1]
            x0, x1 = self.keys.x, self.keys.x + self.keys.w
            row = [self.dot(x0, y, x1, y, r=0.9, I=0.9 * op, col=(1, .78, .5))] if t < T_PEN1 + 0.2 else []
            for tn, m, j, v in NOTES[-40:]:
                d = t - tn
                if 0 <= d < 0.6:                       # 按下去的那一刻，光从键上回到轮廓
                    ym = self.keys.y(m)
                    row.append(self.dot(x1, ym, x1 + 46 * s * (1 - math.exp(-d / 0.1)), ym, r=1.2, I=1.6 * math.exp(-d / 0.16) * op))
            if row:
                E.stars(np.array(row, np.float32))

    def render(self, t):
        t = float(t)
        t0, t1 = max(0.0, t - self.sh / 2), min(TOTAL, t + self.sh / 2)
        return self.draw_ring(t, t0, t1) if t < T_PULL1 or t >= T6 else self.draw_flat(t, t0, t1)


def hy0(L):
    return L["hdr"][1] - 34


def _glints():
    """线身上的亮斑：疏密不匀，转起来才看得出线在往外走。"""
    r = np.random.default_rng(8)
    a, out = 0.0, []
    while a < LEN:
        a += r.uniform(1.6, 6.0)
        out.append((a, r.uniform(0.10, 0.30), r.uniform(1.2, 3.4)))
    return out


GLINT = _glints()
