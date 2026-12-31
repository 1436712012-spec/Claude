#!/bin/bash
# encode.sh <step> [jobs] : every file that is made from the finished pieces. A step is skipped when its result exists; stretches already encoded are kept.
#   h   1920x804, no words or grain (the page lays them over)      mz, mt  1280x536 intermediates without and with words
#   m   the page's smaller tier, cut where h is cut                 s       one small file for browsers that cannot stream
#   r   the file kept in the repository                             master  words, grain, 1920x804, the file to show
# FILM_WORK is the work folder: cuts/ (rendered pieces), edit/cuts_v1.txt, audio/mix.wav, out/layers.bin, out/blank.bin, bin/finish. Results go to fin/.
# After h: segment.py fin/h.mp4 fin/film h 6      after m: segment.py fin/m.mp4 fin/film m fin/film/h.json
S=${FILM_WORK:?set FILM_WORK to the work folder}; F=$(cd "$(dirname "$0")" && pwd); cd "$S"; mkdir -p fin
C=$S/edit/cuts_v1.txt; A=$S/audio/mix.wav; L=$S/out/layers.bin; B=$S/out/blank.bin; N="nice -n 5"; log() { echo "$(date +%H:%M:%S) $*" >> fin/log.txt; }
AQ="aq-mode=3:aq-strength=0.8:deblock=-1,-1:psy-rd=1.0,0.15:qcomp=0.65:bframes=5:ref=4"; CL="aq-mode=3:aq-strength=0.9:psy-rd=0.9,0.08:qcomp=0.65:bframes=6:ref=4"
CM="-pix_fmt yuv420p -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -video_track_timescale 24000 -movflags +faststart"
two() { # two <in> <kbps> <max> <out> [key frame times] : two passes over the whole film
  local K=(); [ -n "$5" ] && K=(-force_key_frames "$5")
  $N ffmpeg -v error -y -i $1 -an -c:v libx264 -preset slow -b:v ${2}k -maxrate ${3}k -bufsize $((2*$3))k -g 48 -keyint_min 24 "${K[@]}" -flags +cgop -x264-params "$CL" -pix_fmt yuv420p -pass 1 -passlogfile $4.log -f null - && $N ffmpeg -v error -y -i $1 -an -c:v libx264 -preset slow -b:v ${2}k -maxrate ${3}k -bufsize $((2*$3))k -g 48 -keyint_min 24 "${K[@]}" -flags +cgop -x264-params "$CL" -pass 2 -passlogfile $4.log $CM $4.part.mp4 && mv $4.part.mp4 $4; }
[ -f fin/web_a.m4a ] || { ffmpeg -v error -y -i $A -af "atrim=start_sample=1024,asetpts=PTS-STARTPTS" -c:a aac -b:a 192k fin/web_a.m4a; ffmpeg -v error -y -i $A -af "atrim=start_sample=1024,asetpts=PTS-STARTPTS" -c:a aac -b:a 112k fin/web_s.m4a; }
case $1 in
 h) [ -f fin/h_v.mp4 ] || $N python3 $F/master.py $S/cuts $C $B bin/finish fin/h_v.mp4 crf=21 grain=0 preset=medium x264="$CL:vbv-maxrate=9000:vbv-bufsize=18000" work=fin/w_h jobs=${2:-4} && ffmpeg -v error -y -i fin/h_v.mp4 -i fin/web_a.m4a -map 0:v -map 1:a -c copy -video_track_timescale 24000 -movflags +faststart fin/h.mp4 && log h $(stat -c %s fin/h.mp4);;
 mz) [ -f fin/mz.mp4 ] || $N python3 $F/master.py $S/cuts $C $B bin/finish fin/mz.mp4 crf=9 grain=0 preset=veryfast size=1280x536 work=fin/w_mz jobs=${2:-4} && log mz $(stat -c %s fin/mz.mp4);;
 mt) [ -f fin/mt.mp4 ] || $N python3 $F/master.py $S/cuts $C $L bin/finish fin/mt.mp4 crf=9 grain=0 preset=veryfast size=1280x536 work=fin/w_mt jobs=${2:-4} && log mt $(stat -c %s fin/mt.mp4);;
 m) [ -f fin/m_v.mp4 ] || two fin/mz.mp4 1400 3600 fin/m_v.mp4 "$(python3 -c "import json; print(','.join('%.4f' % max(0, (round(t * 24) - .4) / 24) for t, n in json.load(open('fin/film/h.json'))['segments']))")"; ffmpeg -v error -y -i fin/m_v.mp4 -i fin/web_a.m4a -map 0:v -map 1:a -c copy -video_track_timescale 24000 -movflags +faststart fin/m.mp4 && log m $(stat -c %s fin/m.mp4);;
 s) [ -f fin/s_v.mp4 ] || two fin/mz.mp4 480 1600 fin/s_v.mp4; ffmpeg -v error -y -i fin/s_v.mp4 -i fin/web_s.m4a -map 0:v -map 1:a -c copy -video_track_timescale 24000 -movflags +faststart fin/small.mp4 && log small $(stat -c %s fin/small.mp4);;
 r) [ -f fin/r_v.mp4 ] || two fin/mt.mp4 790 2600 fin/r_v.mp4; ffmpeg -v error -y -i fin/r_v.mp4 -i $A -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -video_track_timescale 24000 -movflags +faststart -metadata title=0.000127 fin/repo.mp4 && log repo $(stat -c %s fin/repo.mp4);;
 master) [ -f fin/master.mp4 ] || $N python3 $F/master.py $S/cuts $C $L bin/finish fin/master.mp4 audio=$A crf=22 grain=.7 preset=medium x264="$AQ" abr=320 work=fin/w_ma jobs=${2:-4} && log master $(stat -c %s fin/master.mp4);;
esac
