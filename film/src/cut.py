"""剪辑表：全片时间线（秒）。改节奏只改这里。"""
from types import SimpleNamespace as NS
SHOT = {}
def S(name, t0, t1, mod, off=0., **kw): SHOT[name] = NS(name=name, t0=t0, t1=t1, mod=mod, off=off, kw=kw)
S('S01', 0, 13, 's01_sun')
S('S02', 13, 29, 's02_earth')
S('S04', 29, 37, 's04_arks')
S('S05', 37, 44, 's05_worm')
S('S06', 44, 50, 's06_lamps')
S('S07', 50, 58, 's07_snow', view='wide')
S('S08', 58, 65, 's07_snow', view='close')
S('S09', 65, 72.5, 's09_lamp')
S('S10', 72.5, 78, 's10_field', part=0)
S('S11', 78, 90, 's11_bloom')
S('S12', 90, 95, 's10_field', part=1)
S('S13', 95, 105, 's13_city')
for n, a, b in (('S14', 105, 107), ('S15', 107, 109), ('S16', 109, 111), ('S17', 111, 113), ('S18', 113, 114.5), ('S19', 114.5, 116), ('S20', 116, 117.5), ('S21', 117.5, 120)): S(n, a, b, 's14_montage', shot=n)
S('S22', 120, 131, 's22_fleet')
S('S23', 131, 134, 's23_jump')
S('S24', 134, 142, 's24_galaxy')
S('S26', 144.5, 151, 's26_title')
S('S25', 151, 165, 's25_coda')
END = 172.
