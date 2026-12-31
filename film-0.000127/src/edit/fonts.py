#!/usr/bin/env python3
"""Cut the fonts down to the characters that the page really uses: fonts.py <font dir> <web dir>"""
import sys, glob, os, json
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
FD, WEB = sys.argv[1:3]; text = ''.join(open(f, encoding='utf8').read() for f in glob.glob(f'{WEB}/*.html') + glob.glob(f'{WEB}/*.js') + [f'{WEB}/data/film.json', f'{WEB}/data/short.json']); ascii_ = ''.join(chr(c) for c in range(32, 127)) + '·°–—‘’“”…→×−'
for name, src, axes, chars in (('serif', 'NotoSerifSC%5Bwght%5D.ttf', dict(wght=(400, 700)), text + ascii_ + '。，、；：？！“”‘’（）《》……'), ('type', 'SpecialElite-Regular.ttf', None, ascii_), ('mono', 'CourierPrime-Regular.ttf', None, ascii_), ('latin', 'CormorantGaramond%5Bwght%5D.ttf', dict(wght=(500, 700)), ascii_)):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'locl', 'ccmp', 'mark', 'halt', 'palt', 'chws']; o.name_IDs = [0, 1, 2, 13, 14]; f = TTFont(f'{FD}/{src}'); s = subset.Subsetter(o); s.populate(text=''.join(sorted(set(chars)))); s.subset(f)
    if axes: f = instancer.instantiateVariableFont(f, axes)
    out = f'{WEB}/fonts/{name}.woff2'; f.flavor = 'woff2'; f.save(out); print(name, len(set(chars)), 'characters', os.path.getsize(out) // 1024, 'KB')
