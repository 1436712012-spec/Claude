"""Gathers the page: shaders and nesting from the film, the sign sheet, the two typefaces cut down to the characters in use. Sound comes from score.py --stems.   build.py DIR [ONE.html]: also everything in a single file that opens without a network"""
import base64, json, os, re, shutil, subprocess, sys
from PIL import Image
W = os.path.dirname(os.path.abspath(__file__)); I = W + "/.."; out = sys.argv[1]; os.makedirs(out, exist_ok=True); sys.path.insert(0, I)
rules = json.loads(subprocess.run([sys.executable, "-c", "import json,sys; sys.argv=['x']; import finish; print(json.dumps([list(r[0]) for r in finish.RULES]))"], cwd=I, capture_output=True, text=True, check=True).stdout)
strip = lambda s: "\n".join(l for l in (re.sub(r"\s*//.*$", "", l).rstrip() for l in s.split("\n")) if l.strip())
glsl = {f[:-5]: strip(open(f"{I}/shaders/{f}").read()) + "\n" for f in sorted(os.listdir(I + "/shaders")) if f.endswith(".glsl")}; glsl["settle"] = strip(open(W + "/settle.glsl").read()) + "\n"; layers = json.load(open(I + "/layers.json"))
open(out + "/data.js", "w").write("window.INWARD = " + json.dumps(dict(LAYERS=layers, GLSL=glsl, RULES=rules), ensure_ascii=False) + ";\n"); Image.open(I + "/atlas.png").save(out + "/atlas.webp", quality=88, method=6)
for f in ("index.html", "app.js"): shutil.copy(f"{W}/{f}", out)
used = "".join(sorted(set(open(W + "/index.html").read() + open(W + "/app.js").read() + json.dumps([rules, [l["name"] for l in layers]], ensure_ascii=False) + "0123456789")))
for name, font, text in (("serif", os.environ["FONT_ZH"], used), ("brush", os.environ["TITLE_FONT"], "往里")): subprocess.run([sys.executable, "-m", "fontTools.subset", font, f"--text={text}", "--flavor=woff2", f"--output-file={out}/{name}.woff2", "--layout-features=*"], check=True)
uri = lambda f, m: f"data:{m};base64," + base64.b64encode(open(f"{out}/{f}", "rb").read()).decode(); h = open(out + "/index.html").read()
for f in ("serif.woff2", "brush.woff2"): h = h.replace(f'"{f}"', f'"{uri(f, "font/woff2")}"'); os.remove(f"{out}/{f}")
open(out + "/index.html", "w").write(h)
if len(sys.argv) > 2:
    files = {"atlas.webp": uri("atlas.webp", "image/webp"), **{f: uri(f, "audio/mpeg") for f in sorted(os.listdir(out)) if f.endswith(".mp3")}}
    h = h.replace('<script src="data.js"></script>', "<script>" + open(out + "/data.js").read() + "INWARD.FILES = " + json.dumps(files) + ";</script>").replace('<script src="app.js"></script>', "<script>" + open(out + "/app.js").read() + "</script>"); open(sys.argv[2], "w").write(h)
print({f: os.path.getsize(f"{out}/{f}") // 1024 for f in sorted(os.listdir(out))})
