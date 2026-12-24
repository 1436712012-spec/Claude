"""Things that stand in more than one room."""
from kit import *


def crt(c, w, k, wood_, dark, chrome, facing=0., strength=1.0):
    """A television from 1988. Returns the frame of its glass, half sizes. Facing 0 looks towards -y."""
    h = w * .75; R = Matrix.Translation(c) @ Matrix.Rotation(facing, 4, "Z"); P = lambda o: setattr(o, "matrix_world", R @ o.matrix_world)
    W, H = w * 1.55, h * 1.36; ox = -W * .5 + .06 * w + w * .56; o = []
    # the cabinet is a frame around the glass
    t = .045 * w; o += [box((0, .30 * w, H / 2 - t / 2), (W, .62 * w, t), wood_, .012 * w), box((0, .30 * w, -H / 2 + t / 2), (W, .62 * w, t), wood_, .012 * w), box((-W / 2 + t / 2, .30 * w, 0), (t, .62 * w, H), wood_, .012 * w), box((W / 2 - t / 2, .30 * w, 0), (t, .62 * w, H), wood_, .012 * w), box((0, .62 * w, -.02 * w), (W * .72, .34 * w, H * .78), dark, .05 * w)]
    n = 40; gx, gz = w * .56, h * .575; x0 = ox - W * 0
    # bezel: a soft rounded slope from the cabinet's edge to the glass
    an = np.linspace(0, 2 * pi, 4 * n, endpoint=False); sq = lambda a, b, p: np.stack([np.sign(np.cos(an)) * a * np.abs(np.cos(an)) ** (2 / p), np.sign(np.sin(an)) * b * np.abs(np.sin(an)) ** (2 / p)], 1); rings = [(sq(gx * 1.04, gz * 1.06, 14), .0), (sq(gx * 1.02, gz * 1.03, 12), -.018 * w), (sq(gx * .98, gz * .98, 9), -.012 * w), (sq(w / 2 * 1.0, h / 2 * 1.0, 9), .045 * w)]; v = np.concatenate([np.c_[x0 - W * 0 + r[:, 0], np.full(len(r), y), r[:, 1]] for r, y in rings]); m = 4 * n; f = [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i) for j in range(3) for i in range(m)]; o.append(mesh("bezel", v, f, dark, True))
    px = x0 + gx * 1.04; pw = W / 2 - t - px; cx = px + pw / 2; o.append(box((cx, .012 * w, 0), (pw, .03 * w, H - 2 * t), dark, .006 * w))
    for i, z in enumerate((.36, .17)): o.append(lathe([(0, .05 * w), (.045 * w, .05 * w), (.052 * w, .04 * w), (.058 * w, 0)], chrome, 40, (cx, -.004 * w, z * h * 1.1), (pi / 2, 0, 0))); o.append(box((cx, -.056 * w, z * h * 1.1), (.012 * w, .02 * w, .085 * w), dark, .003 * w, (0, .5 + i * 1.1, 0)))
    for i in range(9): o.append(box((cx, -.006 * w, (-.05 - .045 * i) * h * 1.1), (pw * .72, .012 * w, .016 * w), chrome if i == 0 else dark, .003 * w))
    pw_ = lathe([(0, .006 * w), (.012 * w, .004 * w), (.014 * w, 0)], glow("pilot", (1, .08, .03), 14), 16, (cx, -.008 * w, -.5 * h), (pi / 2, 0, 0)); o.append(pw_)
    bpy.context.view_layer.update(); [P(q) for q in o]
    fr = R @ Matrix.Translation((x0, .046 * w, 0)) @ Matrix.Rotation(pi / 2, 4, "X"); wy = way_in(fr, w / 2, h / 2, k, "rect", strength); return wy
def cup(c, s, mat, liquid=None, handle=True):
    lathe([(0, 0), (.032, 0), (.036, .004), (.040, .085), (.0415, .09), (.040, .092), (.038, .088), (.034, .008), (0, .006)], mat, 48, c, scale=(s,) * 3)
    if liquid: lathe([(0, 0), (.0375, 0)], liquid, 40, (c[0], c[1], c[2] + .072 * s), scale=(s,) * 3)
def floor_lamp(c, h, shade, brass, k=45, col=(1, .62, .30)):
    x, y, z = c; lathe([(0, .02), (.13, .018), (.15, 0), (0, 0)], brass, 48, c); tube([(x, y, z + .01), (x, y, z + h)], .011, brass); lathe([(.10, .27), (.185, 0)], shade, 64, (x, y, z + h - .12)); ball((x, y, z + h - .01), .03, glow("bulb", col, k * 1.3)); lamp("POINT", (x, y, z + h), k, col, .04)
def books(x0, x1, y, z, mats, rng, depth=.16, hmax=.24, axis="x", lean=True):
    """A row of books on a shelf from x0 to x1, spines towards -y."""
    x = x0; out = []
    while x < x1 - .02:
        t = rng.uniform(.012, .042); h = hmax * rng.uniform(.62, 1.0); d = depth * rng.uniform(.8, 1); m = mats[int(rng.integers(len(mats)))]
        if rng.uniform() < .03: x += rng.uniform(.03, .10); continue
        a = rng.uniform(-.10, .10) if lean and rng.uniform() < .12 else 0; out.append(box((x + t / 2, y + d / 2, z + h / 2), (t, d, h), m, .002, (0, a, 0), seg=1)); x += t + .0015 + abs(a) * h * .5
    return out
def curtain(x0, x1, y, z0, z1, mat, folds=9, amp=.05, gather=0., seed=0, thick=False, ny=40):
    """Cloth that hangs: folds wider at the hem, tighter where it is held."""
    rng = np.random.default_rng(seed); n = folds * 22; u = np.linspace(0, 1, n); v = np.linspace(0, 1, ny); U, V = np.meshgrid(u, v); ph = rng.uniform(0, 6.28, 4); w = U * folds * 2 * pi + .5 * np.sin(U * 9 + ph[0]) + .25 * np.sin(V * 3 + U * 21 + ph[1]) * V; c = np.sin(w); c = np.sign(c) * np.abs(c) ** .8; a = amp * (.55 + .45 * (1 - V)) * (1 + .4 * np.sin(U * 13 + ph[2])); x = x0 + (x1 - x0) * U + amp * .5 * np.cos(w) * (.6 + .4 * V) ; y_ = y + a * c + .3 * amp * np.sin(U * 5 + V * 2 + ph[3]); z = z0 + (z1 - z0) * V + .015 * np.sin(U * 11) * (V < .01)
    if gather: g = np.exp(-((V - .42) / .16) ** 2) * gather; s = -1 if gather > 0 else 1; x = x + (x0 - x) * np.abs(g) if gather > 0 else x + (x1 - x) * np.abs(g)
    vv = np.stack([x, y_, z], -1).reshape(-1, 3); i = np.arange(n * ny).reshape(ny, n); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); return bigmesh("curtain", vv, f, mat)
def leaf_mesh(L, W, mat, curl=.3, n=9, name="leaf", fold=.25):
    """A leaf lying along +y from the origin."""
    t = np.linspace(0, 1, n); w = W * np.sin(pi * t ** .75) ** .9 * (1 - .15 * t); v = []; 
    for i, a in enumerate(t):
        z = -curl * L * a * a; y = L * a * (1 - .25 * curl * a); v += [(-w[i], y, z + fold * w[i]), (0, y, z), (w[i], y, z + fold * w[i])]
    f = [q for i in range(n - 1) for q in ((3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3), (3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4))]; return bigmesh(name, v, f, mat)
def fur(o, n, length, mat, thick=.0012, tip=.0002, clump=.3, seed=1, comb=(0, 0, -1), k=6, stiff=.5):
    """Hair on a mesh: strands leave along the normal and fall the way they are combed."""
    dg = bpy.context.evaluated_depsgraph_get(); ob = o.evaluated_get(dg); me = ob.to_mesh(); me.calc_loop_triangles(); rng = np.random.default_rng(seed); nv = len(me.vertices); co = np.empty(nv * 3); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3); no = np.empty(nv * 3); me.vertices.foreach_get("normal", no); no = no.reshape(-1, 3); tr = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get("vertices", tr); tr = tr.reshape(-1, 3); a, b, c = co[tr[:, 0]], co[tr[:, 1]], co[tr[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1); i = rng.choice(len(tr), n, p=ar / ar.sum()); u, v = rng.random((2, n)); fl = u + v > 1; u[fl], v[fl] = 1 - u[fl], 1 - v[fl]; w = 1 - u - v; P = (a[i].T * w + b[i].T * u + c[i].T * v).T; N = (no[tr[i, 0]].T * w + no[tr[i, 1]].T * u + no[tr[i, 2]].T * v).T; N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9; Mw = np.array(o.matrix_world); P = P @ Mw[:3, :3].T + Mw[:3, 3]; N = N @ np.linalg.inv(Mw[:3, :3]); N /= np.linalg.norm(N, axis=1)[:, None]; ob.to_mesh_clear()
    comb = np.asarray(comb, float); C = comb if comb.ndim == 2 else np.tile(comb, (n, 1)); T = C - (np.sum(C * N, 1)[:, None]) * N; cl = np.sin(P * 23) * np.cos(P[:, [1, 2, 0]] * 31); d = N * stiff + T * (1 - stiff) + clump * cl + rng.normal(0, .12, (n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; L = length * rng.uniform(.55, 1.15, n); s = np.linspace(0, 1, k); pts = P[:, None] + (d[:, None] * s[None, :, None] + .45 * comb.reshape(-1, 3)[0 if comb.ndim == 1 else slice(None)][None if comb.ndim == 1 else slice(None), None] * (s ** 2)[None, :, None] + (N * .25)[:, None] * (s * (1 - s))[None, :, None]) * L[:, None, None]
    hc = D.hair_curves.new("fur"); hc.add_curves([k] * n); hc.points.foreach_set("position", pts.astype("f4").ravel()); at = hc.attributes.get("radius") or hc.attributes.new("radius", "FLOAT", "POINT"); at.data.foreach_set("value", np.tile(thick + (tip - thick) * s, n).astype("f4")); q = D.objects.new("fur", hc); bpy.context.scene.collection.objects.link(q); q.data.materials.append(mat); q.pass_index = o.pass_index; return q
def hair_mat(name, col, rough=.35, var=.35): m = M(name); r = m.n("HairInfo", "Random"); return m.done(m.n("BsdfHairPrincipled", 0, dict(parametrization="COLOR"), Color=m.mix(r, tuple(a * (1 - var) for a in col), col), Roughness=rough, Radial_Roughness=.4, Random_Roughness=.2))
