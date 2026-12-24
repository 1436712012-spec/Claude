"""Cut the recordings the music plays on and put them into one file.

    python3 -I tools/audio/bank.py <folder that holds vcsl/ and vsco-2-ce/>

Sources (public domain, CC0): Versilian Community Sample Library and VS Chamber Orchestra: Community Edition,
both by Versilian Studios (github.com/sgossner/VCSL, github.com/sgossner/VSCO-2-CE).
Every note is trimmed at its onset, folded to mono, levelled and *measured*: the pack stores the pitch that was really
played, so the game can retune each recording exactly. Layout: uint32 length, JSON index, MP3s end to end.
"""
import json, math, os, struct, subprocess, sys, tempfile
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from measure import onset, pitch  # noqa: E402

SRC = sys.argv[1]; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'assets', 'audio', 'music.pack')
NOTES = {n: i for i, n in enumerate('C C# D D# E F F# G G# A A# B'.split())}
def midi(n): return NOTES[n[:-1]] + 12 * (int(n[-1]) + 1)
Z = 'vcsl/Chordophones/Zithers/Dan Tranh/'; W = 'vcsl/Aerophones/Edge-blown Aerophones/'; I = 'vcsl/Idiophones/Struck Idiophones/'; D = 'vcsl/Membranophones/Struck Membranophones/'; S = 'vsco-2-ce/Strings/'; F = 'vsco-2-ce/Woodwinds/Flute/'; H = 'vsco-2-ce/Brass/F Horn/'; X = 'vsco-2-ce/VSCO 1 Percussion/'

# instrument, file, sounding note (None = unpitched), velocity 0..1, seconds, options
B = []
def add(inst, path, note, vel, sec, **o): B.append((inst, path, note, vel, sec, o))
# the zither: every string of the instrument softly, every other one hard. File names are an octave low.
for f, n in [('B1', 'B2'), ('C#2', 'C#3'), ('D#2', 'D#3'), ('F#2', 'F#3'), ('G#2', 'G#3'), ('b2', 'B3'), ('C#3', 'C#4'), ('D#3', 'D#4'), ('F#3', 'F#4'), ('G#3', 'G#4'), ('B3', 'B4'), ('C#4', 'C#5'), ('D#4', 'D#5'), ('F#4', 'F#5'), ('G#4', 'G#5'), ('B4', 'B5')]:
    add('zheng', f'{Z}Normal/{f}_mf_1.wav', n, 0.35, 3.0 if n[-1] < '5' else 2.2, q=5)
for f, n in [('B1', 'B2'), ('D#2', 'D#3'), ('G#2', 'G#3'), ('B2', 'B3'), ('D#3', 'D#4'), ('F#3', 'F#4'), ('G#3', 'G#4'), ('B3', 'B4'), ('C#4', 'C#5'), ('D#4', 'D#5'), ('F#4', 'F#5'), ('G#4', 'G#5')]:
    add('zheng', f'{Z}Normal/{f}_ff_1.wav', n, 0.95, 2.4 if n[-1] < '5' else 1.8, q=5)
add('sweep', Z + 'Gliss/Gliss_Up_Med_ff_1.wav', None, 0.8, 3.6, q=5, name='up'); add('sweep', Z + 'Gliss/Gliss_Dwn_Med_mf_1.wav', None, 0.5, 3.6, q=5, name='down'); add('sweep', Z + 'Gliss/Gliss_Up_Slw_mf_1.wav', None, 0.4, 4.4, q=5, name='slow')
# end-blown flute: a tenor recorder without vibrato, the breath and the bends are added while playing
for f, n in [('D3', 'D4'), ('F#3', 'F#4'), ('A#3', 'A#4'), ('D4', 'D5'), ('F#4', 'F#5'), ('A4', 'A5')]: add('xiao', f'{W}Baroque Tenor Recorder/Sustain/TenRecorder_Sus_{f}_rr1_Main.wav', n, 0.6, 5.2, q=5)
for f, n in [('C4', 'C5'), ('E4', 'E5'), ('A4', 'A5')]: add('flute', f'{F}expvib/LDFlute_expvib_{f}_v1_1.wav', n, 0.7, 5.0, q=5)
# two-stringed fiddle: a solo violin, its box is replaced by filters
for f, n in [('C4_f', 'C4'), ('E4_f', 'E4'), ('A4_p', 'A4'), ('C5_f', 'C5'), ('E5_p', 'E5'), ('A5_f', 'A5')]: add('erhu', f'{S}Solo Violin/Arco Vib/LLVln_ArcoVib_{f}.wav', n, 0.7, 5.0, q=5)
# string sections, looped by crossfading
for p, n in [('Solo Contrabass/SusVib/BKCtbss_SusVib_F#0_v3_rr1', 'F#1'), ('Cello Section/susvib/susvib_B1_v1_1', 'B2'), ('Cello Section/susvib/susvib_C1_v3_1', 'C2'), ('Cello Section/susvib/susvib_G1_v1_1', 'G2'), ('Cello Section/susvib/susvib_F2_v1_1', 'F3'), ('Viola Section/susvib/ViolaEns_susvib_B2_v2_1', 'B3'), ('Viola Section/susvib/ViolaEns_susvib_E4_v1_1', 'E5'), ('Violin Section/susVib/VlnEns_susVib_F#3_v2', 'F#4'), ('Violin Section/susVib/VlnEns_susVib_C4_v2', 'C5'), ('Violin Section/susVib/VlnEns_susVib_G4_v2', 'G5'), ('Violin Section/susVib/VlnEns_susVib_D5_v1', 'D6')]:
    add('strings', f'{S}{p}.wav', n, 0.6, 5.6, q=6, loop=(1.6, 5.3))
for p, n in [('Cello Section/trem/trem_D2_v2_1', 'D3'), ('Violin Section/Trem/VlnEns_Trem_C4_v1', 'C5')]: add('tremolo', f'{S}{p}.wav', n, 0.6, 5.0, q=6, loop=(1.2, 4.7))
for f, n in [('G1_v2_RR2', 'G2'), ('D2_v2_RR1', 'D3'), ('A2_v2_RR1', 'A3'), ('E3_v2_RR1', 'E4')]: add('spic', f'{S}Cello Section/spic/spic_{f}.wav', n, 0.8, 1.0, q=6)
for f, n in [('C1_v2_RR2', 'C2'), ('G1_v2_RR1', 'G2'), ('D2_v2_RR1', 'D3'), ('A2_v2_RR2', 'A3')]: add('pizz', f'{S}Cello Section/pizzT/pizzT_{f}.wav', n, 0.8, 1.7, q=6)
for f, n in [('D#1_v2_1', 'D#2'), ('D2_v2_1', 'D3'), ('A2_v2_1', 'A3')]: add('horn', f'{H}sus/MOHorn_sus_{f}.wav', n, 0.7, 4.4, q=6)
# glass, bowed metal, chimes, bells
for f, n in [('glass1_D#4_Slow_1', 'D#5'), ('glass2_F#4_Slow_1', 'F#5')]: add('glass', f'vcsl/Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow/{f}_Main.wav', n, 0.5, 6.0, q=6, loop=(2.0, 5.6), at=1.0)
for f, n in [('G3', 'G4'), ('D4', 'D5')]: add('bowed', f'{I}Vibraphone/Bowed/Vibes_bowed_{f}_rr1_Main.wav', n, 0.5, 6.0, q=6)
for f, n in [('F#3', 'F#4'), ('G#3', 'G#4'), ('F#4', 'F#5'), ('C5', 'C6'), ('F#5', 'F#6')]: add('chime', f'{I}Hand Chimes/sus_{f}_r01_main.wav', n, 0.5, 2.6, q=6)
add('bell', I + 'Tubular Bells 1/chimes_F#3_p_rr1.wav', 'F#4', 0.4, 5.5, q=5); add('bell', I + 'Tubular Bells 1/chimes_G#3_ff_rr1.wav', 'G#4', 0.9, 5.5, q=5)
# skin
add('odaiko', D + 'Bass Drum 2/bassdrum_hit_mp1.wav', None, 0.35, 2.2, q=6); add('odaiko', D + 'Bass Drum 2/bassdrum_hit_f.wav', None, 0.7, 2.4, q=6); add('odaiko', D + 'Bass Drum 2/bassdrum_hit_ff.wav', None, 1.0, 2.4, q=6)
add('tang', D + 'Tom 2/Mallet/TomL_HitM_v2_rr1_Mid.wav', None, 0.3, 0.9, q=6); add('tang', D + 'Tom 2/Mallet/TomL_HitM_v3_rr1_Mid.wav', None, 0.6, 1.1, q=6); add('tang', D + 'Tom 2/Mallet/TomL_HitM_v4_rr1_Mid.wav', None, 0.95, 1.2, q=6)
add('tangh', D + 'Tom 1/Mallet/TomH_HitM_v3_rr1_Mid.wav', None, 0.5, 0.9, q=6); add('tangh', D + 'Tom 1/Mallet/TomH_HitM_v4_rr1_Mid.wav', None, 0.95, 1.0, q=6)
add('skin', D + 'Frame Drum/HDrumS_HitMuted_v3_rr1_Sum.wav', None, 0.5, 0.5, q=6); add('skin', D + 'Frame Drum/HDrumS_Hit_v3_rr2_Sum.wav', None, 0.8, 0.9, q=6); add('rub', D + 'Bass Drum 2/bassdrum_rub12.wav', None, 0.8, 3.0, q=6)
# bronze
add('gong', I + 'Gong 1/gong_p.wav', None, 0.2, 6.5, q=5); add('gong', I + 'Gong 1/gong_mf.wav', None, 0.5, 7.0, q=5); add('gong', I + 'Gong 1/gong_f.wav', None, 0.75, 6.5, q=5); add('gong', I + 'Gong 1/gong_fff.wav', None, 1.0, 5.5, q=5); add('luo', I + 'Gong 2/hit_light2.mp3', None, 0.6, 3.0, q=5); add('scrape', I + 'Gong 1/gong_scrape_mf.wav', None, 0.5, 4.2, q=6)
add('bo', I + 'Clash Cymbals 1/cymbal_crash1_short1.wav', None, 0.8, 1.2, q=4); add('bo', I + 'Clash Cymbals 1/cymbal_crash1_mp1.wav', None, 0.4, 2.4, q=4); add('swell', I + 'Suspended Cymbal 1/susCymb1_cresc_2s.wav', None, 0.6, 5.0, q=4); add('cymbal', I + 'Suspended Cymbal 1/susCymb1_hit_mp1.wav', None, 0.4, 3.6, q=4); add('cymbal', I + 'Suspended Cymbal 1/susCymb1_hit_f1.wav', None, 0.8, 4.0, q=4)
add('ling', I + 'Finger Cymbals/Fing_Cymb.wav', None, 0.5, 3.2, q=4); add('handbell', I + 'Hand Bells, Nepalese/HB_3.wav', 'B6', 0.5, 1.8, q=4); add('tree', I + 'Mark Trees/Legacy/windchimes_asc1.wav', None, 0.4, 4.0, q=4)
# wood
add('bang', X + 'varWood/wood_click_f.wav', None, 0.8, 0.45, q=4); add('bang', X + 'varWood/wood_click3.wav', None, 0.5, 0.45, q=4); add('ban', I + 'Claves/Claves2_Hit_v3_rr1_Mid.wav', None, 0.7, 0.35, q=4)
add('muyu', I + 'Slit Drum/LogDrumHi_MedM_v2_rr1_Sum.wav', 'D#3', 0.5, 0.7, q=6); add('muyu', I + 'Slit Drum/LogDrumHi_MedM_v3_rr1_Sum.wav', 'D#3', 0.9, 0.8, q=6)
for i, f in enumerate(['Mid_ShakerHighFaster_Up_rr1', 'Mid_ShakerLowFaster_Up_rr1', 'Mid_ShakerDouble_Down_rr1']): add('sha', f'{I}Shaker, Small/{f}.wav', None, 0.5, 0.3, q=4)
add('shatter', 'vsco-2-ce/Miscellania Raw/Misc 1/glass_break3.wav', None, 0.7, 1.4, q=4)

DB = lambda v: 20 * math.log10(max(v, 1e-9))
index, blob = [], b''
with tempfile.TemporaryDirectory() as tmp:
    for inst, path, note, vel, sec, o in B:
        full = os.path.join(SRC, path)
        if not os.path.exists(full): print('missing', path); continue
        x, sr = sf.read(full, always_2d=True, dtype='float32'); m = x.mean(1); on = max(0, onset(m, sr) - int(0.003 * sr) + int(o.get('at', 0) * sr)); n = int(sec * sr); y = m[on:on + n].astype(np.float64)
        # the rumble of the room goes, the lowest note of the instrument stays
        cut = 24 if note is None else max(24, 440 * 2 ** ((midi(note) - 69) / 12) * 0.55); a = math.exp(-2 * math.pi * cut / sr); lp = np.empty_like(y); s = 0.0
        F_ = np.fft.rfft(y, 2 * len(y)); fr = np.fft.rfftfreq(2 * len(y), 1 / sr); y = np.fft.irfft(F_ * (fr ** 4 / (fr ** 4 + cut ** 4)))[:len(y)]
        k = int(0.002 * sr); y[:k] *= np.linspace(0, 1, k); fade = int(min(0.35 * sec, 1.2) * sr) if 'loop' not in o else int(0.02 * sr); y[-fade:] *= np.cos(np.linspace(0, math.pi / 2, fade)) ** 2 if len(y) >= fade else 1
        # equal loudness inside an instrument: the loudest 50 ms at -15 dBFS, peaks below -1
        w = int(0.05 * sr); c = np.concatenate([[0], np.cumsum(y ** 2)]); rms = math.sqrt(max((c[w:] - c[:-w]).max() / w, 1e-12)); g = min(10 ** (-15 / 20) / rms, 10 ** (-1.2 / 20) / np.abs(y).max()); y *= g
        e = dict(i=inst, v=vel, d=round(len(y) / sr, 3)); cents = ''
        if note:
            t = 440 * 2 ** ((midi(note) - 69) / 12); got = []
            for at in ((0.45, 0.8) if sec > 1.4 else (0.12, 0.2)):
                f, cf = pitch(y, sr, int(at * sr), 0.4 if sec > 1.4 else 0.25, t * 0.93, t * 1.07)
                if f and cf > 0.5: got.append(69 + 12 * math.log2(f / 440))
            e['m'] = round(float(np.median(got)) if got else midi(note), 3); cents = f'{100 * (e["m"] - midi(note)):+.0f}c' + ('' if got else ' (name)')
        if 'loop' in o: e['l'] = list(o['loop'])
        if 'name' in o: e['n'] = o['name']
        wav, mp3 = os.path.join(tmp, 'a.wav'), os.path.join(tmp, 'a.mp3'); sf.write(wav, y, sr, subtype='PCM_24'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', str(o.get('q', 5)), '-map_metadata', '-1', '-id3v2_version', '0', mp3], check=True); data = open(mp3, 'rb').read()
        e['o'], e['s'] = len(blob), len(data); blob += data; index.append(e); print(f'{inst:9s}{note or "-":4s}{vel:.2f} {len(y) / sr:4.1f}s {len(data) / 1024:6.1f} KB  peak {DB(np.abs(y).max()):5.1f}  loud {DB(rms * g):5.1f} {cents}  {os.path.basename(path)}')
head = json.dumps(index, separators=(',', ':')).encode(); os.makedirs(os.path.dirname(OUT), exist_ok=True); open(OUT, 'wb').write(struct.pack('<I', len(head)) + head + blob)
print(f'{len(index)} recordings, {sum(e["d"] for e in index):.0f} s, {os.path.getsize(OUT) / 1e6:.2f} MB')
