"""发布台的数据和素材：python3 build.py 坐标表.json 封面目录

坐标表来自 pyecharts 2.0.8 的 datasets/city_coordinates.json（MIT，格式为 {名字: [经度, 纬度]}）。
输出 cities.json：[名字, 12 月 23 日比 22 日多出的秒数, 夏至比冬至多出的分钟数]；
三张题图 dawn.jpg、night.jpg、six.jpg；标题字体子集 wenkai.woff2（霞鹜文楷，SIL OFL 1.1，需要 fonttools 和 brotli）。
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
import solstice as S  # noqa: E402

ABROAD = {
    "东京": (35.68, 139.69), "大阪": (34.69, 135.50), "首尔": (37.57, 126.98), "新加坡": (1.35, 103.82),
    "曼谷": (13.76, 100.50), "吉隆坡": (3.14, 101.69), "迪拜": (25.20, 55.27), "莫斯科": (55.76, 37.62),
    "伦敦": (51.51, -0.13), "巴黎": (48.86, 2.35), "柏林": (52.52, 13.40), "纽约": (40.71, -74.01),
    "多伦多": (43.65, -79.38), "洛杉矶": (34.05, -118.24), "旧金山": (37.77, -122.42), "西雅图": (47.61, -122.33),
    "温哥华": (49.28, -123.12), "悉尼": (-33.87, 151.21), "墨尔本": (-37.81, 144.96), "奥克兰": (-36.85, 174.76),
}
PROVINCES = "河北 山西 辽宁 吉林省 黑龙江 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆 台湾 内蒙古".split()


def length(lat, lon, *d):
    return S.day(lat, lon, *d)[2]


def record(name, lat, lon):
    a = length(lat, lon, 2026, 12, 22)
    return [name, round(length(lat, lon, 2026, 12, 23) - a, 1), round((length(lat, lon, 2027, 6, 21) - a) / 60)]


def names(table):
    """每个名字只留一份；“某某区”全国重名太多，坐标表里只有其中一处，不收。"""
    out = {}
    for n, (lon, lat) in table.items():
        if n.endswith("区") and not n.endswith("地区") or n in PROVINCES:
            continue
        short = n[:-1] if len(n) > 2 and n[-1] in "市县" and not n.endswith("自治县") else n
        if short not in out or n.endswith("市"):
            out[short] = (lat, lon)
    return out


def font():
    """只留标题里用到的字。"""
    html = open(os.path.join(HERE, "index.html"), encoding="utf8").read()
    used = re.findall(r"<h[12][^>]*>(.*?)</h[12]>", html) + re.findall(r"\[(?:bj\([\d,]+\)|1/0),'(.*?)'", html) + re.findall(r"id:'\w+',n:'(.*?)'", html) + re.findall(r'id="film\d".*?<b>(.*?)</b>', html)
    text = "".join(sorted(set("".join(used)) | set("0123456789.−秒号")))
    subprocess.check_call([sys.executable, "-m", "fontTools.subset", "/usr/share/fonts/truetype/lxgw-wenkai/LXGWWenKai-Bold.ttf", "--text=" + text,
                           "--flavor=woff2", "--output-file=" + os.path.join(HERE, "wenkai.woff2")])
    print("标题字体", len(text), "字", os.path.getsize(os.path.join(HERE, "wenkai.woff2")), "字节")


if __name__ == "__main__":
    font()
    places = names(json.load(open(sys.argv[1], encoding="utf8")))
    odd = [n for n, (la, lo) in places.items() if not (3 < la < 54 and 73 < lo < 136)]
    print("坐标越界、已剔除：", odd)
    for n in odd:
        del places[n]
    gap = {n: abs(record(n, *places[n])[1] - record(n, *S.CITIES[n])[1]) for n in S.CITIES if n in places}
    print(f"与自有坐标核对 {len(gap)} 座城市，秒数最大相差 {max(gap.values()):.1f}：", [n for n, g in gap.items() if g > 0.05])
    places.update(S.CITIES)
    places.update(ABROAD)
    rows = [record(n, *p) for n, p in places.items()]
    with open(os.path.join(HERE, "cities.json"), "w", encoding="utf8") as f:
        f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n")
    print(len(rows), "处；最多", max(rows, key=lambda r: r[1]), "最少", min(rows, key=lambda r: r[1]))
    for n, src in (("dawn", "bili-4x3-dawn"), ("night", "bili-4x3-night"), ("six", "liu-bili-4x3")):
        subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(sys.argv[2], src + ".png"), "-vf", "scale=1200:-2:flags=lanczos",
                               "-q:v", "3", os.path.join(HERE, n + ".jpg")])
