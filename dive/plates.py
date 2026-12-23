"""Photograph a room along the road. python plates.py ROOM look|spill|shoot [--w 270] [--spp 24] [--z a,b] [--step .45]"""
import sys, os, json, time, importlib, glob, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, kit, route
from mathutils import Matrix
B = kit.BUILD; os.makedirs(B + "/layers", exist_ok=True); os.makedirs(B + "/spill", exist_ok=True)
def arg(n, d, f=float): return f(sys.argv[sys.argv.index(n) + 1]) if n in sys.argv else d


def build(k):
    s = kit.reset(); f = glob.glob(f"{os.path.dirname(os.path.abspath(__file__))}/scenes/s{k:02d}_*.py")[0]; kit.AVG.update(json.load(open(B + "/avg.json"), object_hook=lambda d: {int(a): b for a, b in d.items()}) if os.path.exists(B + "/avg.json") else {}); m = importlib.import_module("scenes." + os.path.basename(f)[:-3]); d = m.build(k); ex = d.pop("exit"); d["stir"] = [dict(e) for e in kit.STIR]; d.update(id=k, name=os.path.basename(f)[4:-3], E=np.array(d["E"]).tolist(), X=ex["frame"].tolist(), aX=ex["a"], b=ex["b"], shape=ex["shape"]); json.dump(d, open(f"{B}/layers/{k:02d}.json", "w"), indent=1); return s, route.Layer(d), d
def reach(L, z, z1):
    """How wide the photograph taken at depth z has to be, so that nothing is missing until the next one takes over."""
    C = L.pose(z); need = L.wide(z)
    for q in np.linspace(z, z1, 9):
        V = L.pose(q); w = L.wide(q) + .012; x = float(np.interp(max(q, 0), L.z, L.at))
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for far in (1.5 * float(L.sigma(x)), 6 * float(L.sigma(x)), 500.): P = C[:, :3].T @ (V[:, 3] + V[:, :3] @ (np.array((a * w * .5625, b * w, -1.)) * far) - C[:, 3]); need = max(need, abs(P[1]) / -P[2], abs(P[0]) / -P[2] / .5625) if P[2] < 0 else need
    return min(need * 1.03, 1.7)
def setup(s, w, h, spp):
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100; s.cycles.samples = spp; s.cycles.adaptive_min_samples = max(4, spp // 4); cam = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", cam); s.collection.objects.link(o); s.camera = o; cam.sensor_fit = "VERTICAL"; cam.sensor_height = 24; cam.clip_start = .004; cam.clip_end = 5000; vl = s.view_layers[0]; vl.use_pass_z = True; vl.use_pass_object_index = True; a = vl.aovs.add(); a.name = "hole"; a.type = "VALUE"; vl.cycles.denoising_store_passes = False; return o
def shoot(s, cam, C, tan, path, clip=None):
    """One photograph. Colour in linear light, distance from the camera's plane, where the next room shows, and what is what."""
    M = Matrix.Identity(4)
    for i in range(3):
        for j in range(4): M[i][j] = C[i, j]
    cam.matrix_world = M; cam.data.lens = 12 / tan; cam.data.clip_start = clip or .004; im = s.render.image_settings
    if hasattr(im, "media_type"): im.media_type = "MULTI_LAYER_IMAGE"
    im.file_format = "OPEN_EXR_MULTILAYER"; im.color_depth = "32"; im.exr_codec = "ZIP"; s.render.filepath = path + ".exr"; bpy.ops.render.render(write_still=True); return read(path + ".exr")
def read(p):
    import OpenEXR; f = {}; [f.update({k: np.asarray(v.pixels, "f4") for k, v in q.channels.items()}) for q in OpenEXR.File(p, separate_channels=True).parts]; g = lambda e: next(v for k, v in f.items() if k.endswith(e)); return np.stack([g("Combined." + c) for c in "RGB"], -1), np.minimum(g("Depth.Z"), 4000.), np.clip(g("hole.X"), 0, 1), g("Object Index.X")
def film(x, ev=0., warm=(1, 1, 1)):
    """A quick look, close to the film's own grade."""
    x = np.maximum(x * 2 ** ev * np.array(warm), 0); a, b, c, d, e = 2.51, .03, 2.43, .59, .14; x = x * .8; return np.clip((x * (a * x + b)) / (x * (c * x + d) + e), 0, 1) ** (1 / 2.2)


if __name__ == "__main__":
    k = int(sys.argv[1]); mode = sys.argv[2]; t = time.time(); s, L, d = build(k); s.render.threads_mode = "FIXED"; s.render.threads = arg("--threads", 4, int); w = arg("--w", 270, int); h = w * 16 // 9; tb = time.time() - t
    clip = lambda z: L.aE * -z * .999 + .004 if z < 0 else None
    if mode == "look":
        import cv2; cam = setup(s, w, h, arg("--spp", 24, int)); zs = [float(x) for x in arg("--z", "0,1.2", str).split(",")]; ims = []
        for z in zs: rgb, dep, hole, _ = shoot(s, cam, L.pose(z), L.wide(z), f"{B}/look_{k:02d}", clip(z)); fg = d.get("fog", [(0, 0, 0), 0]); e = d.get("ev", 0.); rgb = rgb * np.array(d.get("tint", (1, 1, 1))) * 2 ** e; f = 1 - np.exp(-fg[1] * np.minimum(dep, 300)[..., None]) * np.where(dep > 1500, .08, 1.)[..., None]; rgb = rgb + (np.array(fg[0]) - rgb) * f; ims.append(film(rgb))
        cv2.imwrite(f"{B}/look_{k:02d}.png", np.hstack(ims)[..., ::-1] * 255); print(f"room {k} {d['name']}: built {tb:.1f}s, shot {(time.time() - t - tb) / len(zs):.1f}s each; depth {L.T:.2f}, ends {L.end():.2f}; objects {len(bpy.data.objects)}")
    elif mode == "spill":
        import cv2, OpenEXR; cam = setup(s, 90, max(8, int(90 * d.get("aspect", 1.78))), 48); C = L.pose(-2.1); s.render.resolution_y = int(round(90 * d.get("aspect", 1.78))); rgb, dep, hole, _ = shoot(s, cam, C, d.get("aspect", 1.78) / 2.1, f"{B}/spill/_{k:02d}", clip(-2.1)); rgb = np.clip(rgb * 2 ** d.get("ev", 0.), 0, 12); OpenEXR.File({"compression": OpenEXR.ZIP_COMPRESSION, "type": OpenEXR.scanlineimage}, {"RGB": rgb.astype("f4")}).write(f"{B}/spill/{k:02d}.exr"); print("spill", k, rgb.mean((0, 1)).round(3), f"{time.time() - t:.0f}s")
    else:
        out = f"{B}/{arg('--out', 'plates', str)}/{k:02d}"; os.makedirs(out, exist_ok=True); cam = setup(s, w, h, arg("--spp", 48, int)); st = route.stops(L, arg("--step", .65)); json.dump(st, open(out + "/stops.json", "w"))
        W0, H0 = w, h
        ids = [(e["lo"], e["hi"]) for e in d["stir"] if e["clean"]]; gone = [o for o in bpy.data.objects if any(a <= o.pass_index <= b for a, b in ids) and not o.hide_render]
        for i, z in enumerate(st):
            p = f"{out}/{i:02d}"
            slow = next(c for c in route.CUE if c[0] == k)[1] > 2; hd = slow and i in ((2, 3, 4) if k == 15 else (2, 3)); w, h = (W0 * 2, H0 * 2) if hd else (W0, H0); have = np.load(p + ".npz") if os.path.exists(p + ".npz") else None          # where one stands and looks, the picture is four times as large
            keep = have is not None and have["rgb"].shape[1] == w
            if keep and (not gone or "z2" in have): continue
            t1 = time.time(); n_ = arg("--spp", 24, int); s.render.resolution_x, s.render.resolution_y = w, h; s.cycles.samples = int(n_ * .66) if hd or slow else int(n_ * .85)          # the others are only seen in a rush
            tan = reach(L, z, st[i + 1] if i + 1 < len(st) else min(z + .3, L.T)) if z >= 0 else max(1.7778, L.d.get("aspect", 1.78)) / 2.1 * 1.06; C = L.pose(z); more = {}
            if keep: rgb, dep, hole, idx, tan = have["rgb"], have["z"], have["hole"] / 255., have["idx"], float(have["tan"]); C = have["C"]          # only the clean picture is missing
            else: rgb, dep, hole, idx = shoot(s, cam, C, tan, p, clip(z))
            if gone:                                                            # the same picture once more without the things that move
                [setattr(o, "hide_render", True) for o in gone]; s.render.resolution_x, s.render.resolution_y = w // 2, h // 2; r2, d2, h2, _ = shoot(s, cam, C, tan, p, clip(z)); more = dict(rgb2=r2.astype("f2"), z2=d2.astype("f4"), hole2=(h2 * 255).astype("u1")); s.render.resolution_x, s.render.resolution_y = w, h; [setattr(o, "hide_render", False) for o in gone]
            np.savez(p + "_.npz", **more, rgb=rgb.astype("f2"), z=dep.astype("f4"), hole=(hole * 255).astype("u1"), idx=(idx if idx is not None else hole * 0).astype("u1"), C=C, tan=tan, at=z); os.replace(p + "_.npz", p + ".npz"); os.remove(p + ".exr"); print(f"room {k} plate {i}/{len(st) - 1} z={z:.2f} {rgb.shape[1]}px{' +clean' if gone else ''} {time.time() - t1:.0f}s", flush=True)
