"""The real sky over 35N 105E at the moment of the 123rd minute (2022-12-18 17:44 UTC), from the HYG catalogue.
usage: sky.py hygdata_v41.csv out.bin   rows: x(right) y(up) z(towards viewer) magnitude B-V ; view azimuth is Orion's"""
import sys, csv, numpy as np
from astropy.time import Time; from astropy.coordinates import get_body, solar_system_ephemeris; import astropy.units as u
from astropy.utils import iers; iers.conf.auto_download = False; iers.conf.iers_degraded_accuracy = 'warn'
t = Time('2022-12-18T17:44:00'); lat, lon = np.radians(35.), 105.; lst = t.sidereal_time('mean', longitude=lon * u.deg).radian
ra, dec, mag, ci = [], [], [], []
for r in csv.DictReader(open(sys.argv[1])):
    if r['id'] == '0': continue
    ra.append(float(r['ra']) * np.pi / 12); dec.append(np.radians(float(r['dec']))); mag.append(float(r['mag'])); ci.append(float(r['ci']) if r['ci'] else .6)
solar_system_ephemeris.set('builtin')
for b, m, c in (('mars', -1.5, 1.5), ('jupiter', -2.5, .8), ('uranus', 5.7, .5)): q = get_body(b, t); ra.append(q.ra.radian); dec.append(q.dec.radian); mag.append(m); ci.append(c); print(b, q.ra.to_string(u.hour, precision=0), q.dec.to_string(precision=0))
ra, dec, mag, ci = map(np.array, (ra, dec, mag, ci)); H = lst - ra
def horiz(H, dec): # east, up, north
    return np.stack([-np.cos(dec) * np.sin(H), np.sin(lat) * np.sin(dec) + np.cos(lat) * np.cos(dec) * np.cos(H), np.cos(lat) * np.sin(dec) - np.sin(lat) * np.cos(dec) * np.cos(H)], -1)
v = horiz(H, dec); o = horiz(lst - np.radians(83.8), np.radians(-1.2)); az = np.arctan2(o[0], o[2]); print('Orion az %.1f alt %.1f' % (np.degrees(az) % 360, np.degrees(np.arcsin(o[1]))))
f = np.array([np.sin(az), np.cos(az)]); r = np.array([np.cos(az), -np.sin(az)]) # forward and right on the horizon, (east, north)
x = v[:, 0] * r[0] + v[:, 2] * r[1]; z = -(v[:, 0] * f[0] + v[:, 2] * f[1]); k = v[:, 1] > -.12; A = np.stack([x, v[:, 1], z, mag, ci], -1)[k].astype(np.float32); A = A[np.argsort(-A[:, 3])]
np.concatenate([np.array([len(A)], np.float32), A.ravel()]).tofile(sys.argv[2]); print(len(A), 'stars above the horizon; brightest', A[-5:, 3])
