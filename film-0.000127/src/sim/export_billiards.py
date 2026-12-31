"""npz from billiards.py -> flat binary for the renderer. usage: export_billiards.py in.npz out.bin"""
import sys, numpy as np
z = np.load(sys.argv[1]); f = open(sys.argv[2], 'wb'); f.write(np.array([z['tsep_person'], z['tsep'], z['r']], np.float32).tobytes())
for k in '021': # alone, with a bystander, with the electron
    t, p, v, e = z['t' + k], z['p' + k], z['v' + k], z['e' + k]; f.write(np.array([len(t)], np.int32).tobytes()); f.write(np.concatenate([t[:, None], p.reshape(len(t), 32), v.reshape(len(t), 32), e], 1).astype(np.float32).tobytes())
f.close(); print('split with bystander %.2f s, with electron %.2f s' % (z['tsep_person'], z['tsep']))
