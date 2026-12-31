#!/bin/bash
# build.sh <step> : the ninety-second film from its script to the finished files, one step after the other. FILM_SCRATCH is the work folder.
#   voice   the narrator reads script.txt once; where every character falls; the sentences, untouched inside       (FILM_VOICE: folder of Qwen3-TTS-12Hz-1.7B-VoiceDesign)
#   cut     timeline.py: every picture cue, every caption and every sound cue from the recorded voice
#   sound   score, sounds, rooms, mix; then a recogniser checks that every sentence can be understood
#   words   subtitles, digits, evidence, last line: layers for finish.cpp in both framings, .srt, and the page's short.json
#   wide, upright      the pictures, in small pieces that are never made twice                                      (FILM_BIN: the renderer, FILM_ASSETS: its data)
#   files   everything made from the pieces: masters, light files, the page's tiers                                (bin/finish and out/blank.bin as for the long film)
#   page    the page's pieces in $FILM_SCRATCH/page
set -e; H=$(cd "$(dirname "$0")" && pwd); S=${FILM_SCRATCH:?set FILM_SCRATCH to the work folder}; P=${PYTHON:-python3}; export OMP_NUM_THREADS=1; cd "$H"; mkdir -p "$S"/{vo/full,edit,audio/room,out,cuts,cuts_v,fin}
par() { local p r=0; for p in "${PID[@]}"; do wait $p || r=1; done; PID=(); return $r; }                         # wait for all, fail if one failed
export FILM_WORK=$S FILM_CUTS=$S/edit/cuts.txt FILM_PIECES=$H/pieces.json FILM_ZONES= FILM_CRF=20 FILM_KBPS="h=4500:16000 m=1700:4500 u=5000:16000 v=1900:5500 s=700:2400 sv=700:2400 r=2300:7000 ur=2300:7000"
case $1 in
 voice) OMP_NUM_THREADS=4 $P voice.py "$FILM_VOICE" script.txt "$S/vo/full" 7; $P align.py "$S/vo/full/7.wav" script.txt "$S/vo/take.json"; $P pieces.py "$S/vo/full/7.wav" "$S/vo/take.json" "$S/vo";;
 cut) $P timeline.py;;
 sound) for n in "open wings" "chain eye line" "goal missing" "answer title"; do $P score.py $n & PID+=($!); done; par; for n in "open wings chain" "eye line goal" "missing answer" "title ticks"; do $P sound.py $n & PID+=($!); done; par
   A=$(cd "$S/audio" && ls *.json | sed 's/\.json$//' | grep -vx 'calibration\|trim'); echo $A | xargs -n 5 -P 4 $P mix.py rooms; $P mix.py final; $P mix.py report 2; $P hear.py;;
 words) $P titles.py "$S/edit/timeline.json" "$S/fonts" "$S/out/layers.bin" "$S/out/texts.json" "$S/out/sub"; $P titles.py "$S/edit/timeline.json" "$S/fonts" "$S/out/layers_v.bin" 1080x1920; $P webdata.py "$S/edit/timeline.json" "$S/out/texts.json" ../../web/data/short.json;;
 wide) $P ../edit/render_all.py "$FILM_BIN" "$FILM_CUTS" "$S/cuts" 4 1920;;
 upright) $P ../edit/render_all.py "$FILM_BIN" "$FILM_CUTS" "$S/cuts_v" 4 1080x1920;;
 files) for k in ${2:-master um mt r ut ur hz h mz m s uf u uz v sv}; do bash ../edit/encode.sh $k 4; done;;
 page) mkdir -p "$S/page"; for k in h m u v; do $P ../edit/segment.py "$S/fin/$k.mp4" "$S/page" $k pieces.json; done; cp "$S/fin/small.mp4" "$S/fin/small_v.mp4" "$S/page/";;
 *) sed -n 2,11p "$0";;
esac
