"""冬至与昼长的天文计算（Meeus《Astronomical Algorithms》低精度太阳位置，误差约 0.01 度）。

用途：影片里出现的每一个时刻和秒数都由这里算出，不引用二手数据。
"""
import json
import math
import sys
from datetime import datetime, timedelta, timezone

BJ = timezone(timedelta(hours=8))
RAD = math.pi / 180


def julian_day(t):
    t = t.astimezone(timezone.utc)
    return t.timestamp() / 86400 + 2440587.5


def sun(t):
    """返回 (视黄经, 赤纬, 时差)，单位：弧度、弧度、分钟。"""
    T = (julian_day(t) + 70 / 86400 - 2451545.0) / 36525  # +70s：地球时与世界时之差
    L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T
    M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * RAD
    C = ((1.914602 - 0.004817 * T - 0.000014 * T * T) * math.sin(M)
         + (0.019993 - 0.000101 * T) * math.sin(2 * M) + 0.000289 * math.sin(3 * M))
    om = (125.04 - 1934.136 * T) * RAD
    lam = (L0 + C - 0.00569 - 0.00478 * math.sin(om)) * RAD
    eps = (23.439291 - 0.0130042 * T + 0.00256 * math.cos(om)) * RAD
    dec = math.asin(math.sin(eps) * math.sin(lam))
    ra = math.atan2(math.cos(eps) * math.sin(lam), math.cos(lam))
    eot = (L0 * RAD - 0.0057183 * RAD - ra + math.pi) % (2 * math.pi) - math.pi
    return lam % (2 * math.pi), dec, eot / RAD * 4


def solstice(year):
    """太阳视黄经等于 270 度的时刻。"""
    a = datetime(year, 12, 19, tzinfo=timezone.utc)
    b = datetime(year, 12, 24, tzinfo=timezone.utc)
    f = lambda t: math.remainder(sun(t)[0] - 1.5 * math.pi, 2 * math.pi)
    for _ in range(60):
        m = a + (b - a) / 2
        a, b = (m, b) if f(m) < 0 else (a, m)
    return a


def day(lat, lon, y, m, d, tz=BJ):
    """当地日期的 (日出, 日落, 昼长秒)。太阳上边缘触地平线，含标准大气折射。"""
    noon = datetime(y, m, d, 12, tzinfo=tz)
    res = []
    for sign in (-1, 1):
        t = noon
        for _ in range(8):
            _, dec, eot = sun(t)
            c = (math.sin(-0.8333 * RAD) - math.sin(lat * RAD) * math.sin(dec)) / (math.cos(lat * RAD) * math.cos(dec))
            h = math.degrees(math.acos(c)) / 15
            utc_h = 12 - lon / 15 - eot / 60 + sign * h
            t = datetime(y, m, d, tzinfo=timezone.utc) + timedelta(hours=utc_h)
        res.append(t.astimezone(tz))
    return res[0], res[1], (res[1] - res[0]).total_seconds()


CITIES = {
    "北京": (39.90, 116.40), "上海": (31.23, 121.47), "广州": (23.13, 113.26), "深圳": (22.54, 114.06),
    "成都": (30.57, 104.07), "重庆": (29.56, 106.55), "杭州": (30.27, 120.16), "武汉": (30.59, 114.31),
    "西安": (34.34, 108.94), "南京": (32.06, 118.80), "天津": (39.08, 117.20), "苏州": (31.30, 120.58),
    "郑州": (34.75, 113.62), "长沙": (28.23, 112.94), "沈阳": (41.80, 123.43), "哈尔滨": (45.80, 126.53),
    "长春": (43.82, 125.32), "大连": (38.91, 121.61), "青岛": (36.07, 120.38), "济南": (36.65, 117.12),
    "合肥": (31.82, 117.23), "福州": (26.07, 119.30), "厦门": (24.48, 118.09), "南昌": (28.68, 115.86),
    "昆明": (25.04, 102.71), "贵阳": (26.65, 106.63), "南宁": (22.82, 108.37), "海口": (20.04, 110.20),
    "太原": (37.87, 112.55), "石家庄": (38.04, 114.51), "呼和浩特": (40.84, 111.75), "兰州": (36.06, 103.83),
    "西宁": (36.62, 101.78), "银川": (38.49, 106.23), "乌鲁木齐": (43.83, 87.62), "拉萨": (29.65, 91.14),
    "香港": (22.32, 114.17), "澳门": (22.20, 113.55), "台北": (25.03, 121.57), "漠河": (52.97, 122.54),
}

if __name__ == "__main__":
    s = solstice(2026)
    print("冬至交节（北京时间）:", s.astimezone(BJ).strftime("%Y-%m-%d %H:%M:%S"))
    for y in (2024, 2025):
        print("  校验", y, solstice(y).strftime("%Y-%m-%d %H:%M:%S UTC"))
    lat, lon = CITIES["北京"]
    prev = None
    for dd in range(19, 28):
        r, st, L = day(lat, lon, 2026, 12, dd)
        delta = "" if prev is None else f"{L - prev:+.2f}s"
        print(f"北京 12-{dd} 日出 {r:%H:%M:%S} 日落 {st:%H:%M:%S} 昼长 {int(L//3600)}h{int(L%3600//60):02d}m{L%60:04.1f}s {delta}")
        prev = L
    rows = []
    for c, (la, lo) in CITIES.items():
        a, b = day(la, lo, 2026, 12, 22)[2], day(la, lo, 2026, 12, 23)[2]
        w = day(la, lo, 2027, 6, 21)[2]
        rows.append(dict(city=c, lat=la, lon=lo, day22=a, plus=b - a, summer=w - a))
    if "--json" in sys.argv:
        json.dump(rows, open(sys.argv[sys.argv.index("--json") + 1], "w"), ensure_ascii=False, indent=1)
    for r in sorted(rows, key=lambda r: -r["plus"]):
        print(f"{r['city']}\t昼长 {int(r['day22']//3600)}h{int(r['day22']%3600//60):02d}m\t明天多 {r['plus']:.1f} 秒\t到夏至多 {r['summer']/60:.0f} 分钟")
