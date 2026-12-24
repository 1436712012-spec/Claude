"""Puts the screening page together: two light copies of the films, their posters, the lettering.   build.py OUTDIR   (expects wangli.mp4, tongchen.mp4 and the two .jpg in OUTDIR)"""
import base64, os, subprocess, sys, tempfile
W = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]; h = open(W + "/index.html").read().replace("PLAY_URL", os.environ.get("PLAY_URL", "#"))          # where the live version of the dream is
for key, font, text in (("SERIF", os.environ["FONT_ZH"], "".join(sorted(set(h) | set("0123456789%MB")))), ("BRUSH", os.environ["TITLE_FONT"], "往里同尘")):
    with tempfile.NamedTemporaryFile(suffix=".woff2") as t: subprocess.run([sys.executable, "-m", "fontTools.subset", font, f"--text={text}", "--flavor=woff2", f"--output-file={t.name}"], check=True); h = h.replace(f'"{key}"', '"data:font/woff2;base64,' + base64.b64encode(open(t.name, "rb").read()).decode() + '"')
open(out + "/index.html", "w").write(h); print({f: round(os.path.getsize(f"{out}/{f}") / 1048576, 2) for f in sorted(os.listdir(out))}, "MiB")
