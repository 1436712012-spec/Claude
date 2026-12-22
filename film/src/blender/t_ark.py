import bl, bpy, numpy as np, props, look, sys
sc = bl.reset(spp=int(sys.argv[1]), w=1280, h=536, bounces=2); a = props.ark(); bl.bg(.02, .03, .05, .08)
bl.light('SUN', (0, 0, 1), (1.0, .93, .84), 5.5, look=(-.35, -.9, .15), angle=.01); L = bl.light('SUN', (0, 0, 0), (.25, .5, 1.0), .55, look=(0, .3, 1), angle=2.0)
v = sys.argv[2]
if v == 'side': bl.camera((4, -30, 7), (1.2, 0, 0), fov=56)
else: bl.camera((19.5, -9.5, 4.2), (6.0, 0, -.2), fov=46)
print(v, round(bl.render(f'/sp/look/ark_{v}.exr'), 1)); d = bl.read(f'/sp/look/ark_{v}.exr'); look.save(f'/sp/look/ark_{v}.png', look.finish(d['Combined'][..., :3], 0, exp=1.0, bloom=.14, streak=.02))
