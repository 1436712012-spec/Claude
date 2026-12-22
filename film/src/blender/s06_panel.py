"""镜头 06：六艘方舟的状态灯。微距，对焦在 05 秋菊号。灯组 k1..k6 分开输出，后期里一盏盏熄灭。单位 cm。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, props, math; from props import *; from PIL import Image, ImageDraw, ImageFont
F = '/usr/share/fonts/opentype/noto/'; TX = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'cache')
def label(i, zh, en, lost=False):
    """铭牌贴图：白=刻字。前四块被磨花，只剩编号"""
    im = Image.new('L', (1024, 360), 0); d = ImageDraw.Draw(im); f = lambda n, s, k=0: ImageFont.truetype(F + n, s, index=k); d.text((44, 176), f'{i:02d}', 255, f('NotoSansCJK-Bold.ttc', 190), anchor='lm'); d.line((318, 60, 318, 300), 180, 4)
    if zh: d.text((352, 132), zh, 255, f('NotoSerifCJK-Bold.ttc', 150, 2), anchor='lm'); d.text((356, 262), en, 230, f('NotoSansCJK-Medium.ttc', 58), anchor='lm')
    a = np.asarray(im, np.float32) / 255; r = np.random.default_rng(i)
    if lost: d.text((352, 132), '〓〓', 255, f('NotoSerifCJK-Bold.ttc', 150, 2), anchor='lm')
    import cv2
    sc = np.zeros((360, 1024), np.float32)
    for _ in range(70 if not lost else 420): x, y, L, an = r.integers(1024), r.integers(360), r.integers(20, 260), r.normal(.15, .25); cv2.line(sc, (int(x), int(y)), (int(x + L * math.cos(an)), int(y + L * math.sin(an))), float(r.uniform(.1, .7)), int(r.integers(1, 3 if not lost else 5)), cv2.LINE_AA)
    n = cv2.GaussianBlur(r.normal(0, 1, (360, 1024)).astype(np.float32), (0, 0), 3); a = np.clip(a * (1 - np.clip(sc, 0, 1) * (.35 if not lost else .85)) * np.clip(.92 + n * 1.2, .4, 1), 0, 1); q = np.stack([a, sc, n * .5 + .5], -1); p = f'{TX}/label{i}.png'; cv2.imwrite(p, (np.clip(q[..., ::-1], 0, 1) * 255).astype(np.uint8)); return p
def build(w, spp):
    sc = bl.reset(spp=spp, w=w, h=round(w * 804 / 1920), bounces=4, thr=.01, denoise=False); bl.aux(); bpy.context.view_layer.use_pass_z = True; bl.groups('amb', *[f'k{i}' for i in range(1, 7)]); r = np.random.default_rng(6); b, bf = box()
    n = NT_('panel'); g = n('Coord').outputs['Object']; br = n('Noise', {'Vector': n('Map', {0: g, 3: (.35, 26., 26.)}), 'Scale': 1., 'Detail': 8., 'Roughness': .6}); bl_ = n('Noise', {'Vector': g, 'Scale': .22, 'Detail': 9., 'Roughness': .66}); sp = n('Noise', {'Vector': g, 'Scale': 3.4, 'Detail': 8., 'Roughness': .75})
    wear = n.rng(sp.outputs[0], .60, .66); base = n.mix(wear, n.mix(n.rng(bl_.outputs[0], .35, .65), (.030, .036, .038), (.055, .062, .062)), (.42, .40, .37)); pm = n.out(n('Principled', {'Base Color': base, 'Roughness': n.math('ADD', n.math('MULTIPLY', br.outputs[0], .35), .28), 'Metallic': n.math('MULTIPLY', wear, .95), 'Normal': n('Bump', {'Height': n.math('ADD', n.math('MULTIPLY', br.outputs[0], .12), n.math('MULTIPLY', wear, -.5)), 'Strength': .5, 'Distance': .04})}))
    X, Y = np.meshgrid(np.linspace(-26, 34, 2), np.linspace(-14, 26, 2)); mesh('panel', np.stack([X, Y, 0 * X], -1), grid_faces(1, 2, 2), pm, False); steel = hull_mat('st', (.30, .30, .29), scale=3., rough=.30, metal=1., rust=.10, bump=.02); dark = pbr('dk', (.012, .012, .013), .35)
    J = Join(); R = rot('y', -math.pi / 2)
    for k in range(6):
        x = 4.2 * k; v, f = lathe([(0, 1.95), (.16, 1.95), (.24, 1.86), (.24, 1.50), (.50, 1.44), (.62, 1.36), (.62, 1.20), (.1, 1.16)], 72); J.add(v @ R.T, f, (x, 0, 0))
        for a in np.arange(12) * math.pi / 6: J.add(b * [.10, .16, .26], bf, (x + 1.47 * math.cos(a), 1.47 * math.sin(a), .38), rot('z', a))
        J.add(b * [1.0, .62, .06], bf, (x, 3.6, .03)); v, f = lathe([(0, .34), (.22, .34), (.28, .26), (.28, .15)], 24); J.add(v @ R.T, f, (x, 3.6, .06)); v, f = tube(np.array([[0, 0, .2], [0, .20, .65], [0, .42, 1.15]]), np.array([.10, .13, .19]), 14); J.add(v, f, (x, 3.6, .1))
        for sx in (-1.74, 1.74):
            for sy in (-.55, .55): v, f = lathe([(0, 0), (0, .085), (.03, .085), (.05, .055), (.05, 0)], 16); J.add(v @ R.T, f, (x + sx, -3.02 + sy, .11))
    for x in np.arange(-24, 33, 4.2): 
        for y in (-5.4, 6.4): v, f = lathe([(0, .30), (.10, .28), (.16, .18), (.16, 0)], 20); J.add(v @ R.T, f, (x + 2.1, y, 0))
    J.add(b * [58, .10, .10], bf, (4, -5.0, .02)); J.add(b * [58, .10, .10], bf, (4, 5.6, .02)); o = J.build('hw', [steel], True); md = o.modifiers.new('e', 'EDGE_SPLIT'); md.split_angle = .55
    for k in range(6):
        x = 4.2 * k; g_ = f'k{k + 1}'; z = np.linspace(0, 1, 20); pr = np.stack([.30 + 1.02 * np.sin(z * math.pi / 2), 1.22 * np.cos(z * math.pi / 2) + 1e-3], -1); v, f = lathe(pr, 64); v = v @ R.T + [x, 0, 0]
        m = NT_('lens' + g_); co = m('Coord').outputs['Object']; fz = m('Layer', {0: .35}).outputs['Facing']; rb = m('Wave', {'Vector': m('Map', {0: co, 1: (-x, 0, 0)}), 'Scale': 2.6}, wave_type='RINGS', rings_direction='Z'); bp = m('Bump', {'Height': rb, 'Strength': .5, 'Distance': .05}); dirt = m('Noise', {'Vector': co, 'Scale': 1.6, 'Detail': 8., 'Roughness': .7})
        glass = m('MixS', {0: .55, 1: m('Principled', {'Base Color': (.20, .060, .008), 'Roughness': m.rng(dirt.outputs[0], .4, .7, .05, .35), 'Specular IOR Level': .7, 'Coat Weight': .8, 'Coat Roughness': .05, 'Normal': bp}), 2: m('Translucent', {0: (.5, .16, .02)})}); hot = m('Emission', {0: m.ramp(fz, [(0, (1.0, .74, .38)), (.35, (1.0, .50, .12)), (1, (.85, .20, .015))]), 1: m.math('MULTIPLY', m.ramp(fz, [(0, 1.), (.5, .42), (1, .10)]), m.math('ADD', m.math('MULTIPLY', rb.outputs[1], 14.), 22.))})
        gl = mesh('lens' + g_, v, f, m.out(glass), True); e = mesh('glow' + g_, v * [1, 1, .999] + [0, 0, .004], f, m.m, True); q = NT_('em' + g_); fz2 = q('Layer', {0: .35}).outputs['Facing']; co2 = q('Coord').outputs['Object']; rb2 = q('Wave', {'Vector': q('Map', {0: co2, 1: (-x, 0, 0)}), 'Scale': 2.6}, wave_type='RINGS', rings_direction='Z')
        em = q('Emission', {0: q.ramp(fz2, [(0, (1.0, .70, .32)), (.35, (1.0, .46, .10)), (1, (.85, .18, .012))]), 1: q.math('MULTIPLY', q.ramp(fz2, [(0, 1.), (.5, .42), (1, .10)]), q.math('ADD', q.math('MULTIPLY', rb2.outputs[1], 7.), 9.))}); e.data.materials.clear(); e.data.materials.append(q.out(q('AddS', {0: em, 1: q('Transparent', {0: (1, 1, 1)})}))); e.lightgroup = g_; e.visible_shadow = False
        bl.light('POINT', (x, 0, 1.75), AMB, 26., .5, group=g_)
        nm = {5: ('秋菊', 'CHRYSANTHEMUM'), 6: ('风信子', 'HYACINTH')}.get(k + 1, ('', '')); p = label(k + 1, *nm, lost=k < 4); L = NT_('lab' + g_); im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; t = L('Img', {0: L.attr('uvv', 'Vector')}); t.image = im; sp_ = L('ShaderNodeSeparateColor', {0: t.outputs[0]})
        lm = L.out(L('Principled', {'Base Color': L.mix(L.math('MAXIMUM', sp_.outputs[0], L.math('MULTIPLY', sp_.outputs[1], .30)), (.010, .010, .011), (.80, .78, .72)), 'Roughness': .34, 'Normal': L('Bump', {'Height': L.math('MULTIPLY', sp_.outputs[0], -1.), 'Strength': .6, 'Distance': .03})})); lw, lh = 3.7, 1.30; pv = np.array([[-lw / 2, -lh / 2, .12], [lw / 2, -lh / 2, .12], [lw / 2, lh / 2, .12], [-lw / 2, lh / 2, .12]]) + [x, -3.02, 0]; mesh('plate' + g_, pv, np.array([[0, 1, 2, 3]]), lm, False, attrs=dict(uvv=np.array([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]))); mesh('pb' + g_, b * [lw + .16, lh + .16, .1] + [x, -3.02, .055], bf, steel, False)
    bl.bg(.25, .42, .75, .020, 'amb'); bl.light('AREA', (-14, 16, 18), (.55, .72, 1.0), 2600, 9, look=(8, 0, 0), group='amb'); bl.light('AREA', (34, 10, 9), (.55, .72, 1.0), 700, 4, look=(16, 0, 0), group='amb')
    foc = np.array([16.8, -2.3, .4]); bl.camera((23.6, -14.6, 6.6), (15.5, -.9, .55), fov=47, focus=tuple(foc), fstop=.085); return sc
if __name__ == '__main__': build(int(sys.argv[2]), int(sys.argv[3])); print(round(bl.render(sys.argv[1]), 1), 's', flush=True)
