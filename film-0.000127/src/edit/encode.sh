#!/bin/bash
# encode.sh <step> [jobs] : every file that is made from the finished pieces. A step is skipped when its result exists; stretches already encoded are kept.
#   hz, mz  intermediates without words or grain, 1920x804 and 1280x536      mt  1280x536 with words
#   h, m    the page's two tiers (the page lays words and grain over them); both can be cut at the moments in pieces.json
#   s       one small file for browsers that cannot stream. h + m + s + the page have to stay under 256 MiB together
#   r   the file kept in the repository                             master  words, grain, 1920x804, the file to show
#   ut  720x1280 with words, intermediate      ur  the upright file kept in the repository      um  the upright master, 1080x1920
#   uf, uz  intermediates without words or grain, 1080x1920 and 720x1280      sv  the small upright file for browsers that cannot stream
#   u, v    the page's two upright tiers, fine and light; a key frame every second, because a turned phone waits for the next one
# FILM_WORK is the work folder: cuts/ (rendered pieces), edit/cuts_v1.txt, audio/mix.wav, out/layers.bin, out/blank.bin, bin/finish;
# for the upright film cuts_v/ and out/layers_v.bin. Results go to fin/.
# Then, for each tier: segment.py fin/h.mp4 <film dir> h src/edit/pieces.json (so with m, u and v), and page.py puts the page together
# After a change to single shots: render the pieces again, look with check.py (whole pictures) and pops.py (tiles of the picture), delete the results
# above that hold those pieces and run their steps; the page's own pieces are renewed one by one with repiece.py
# Another film with the same machinery (src/short/build.sh): FILM_CUTS its list of cuts, FILM_PIECES the moments where the page's pieces begin,
# FILM_KBPS "h=4500:16000 m=…" its own rates, average and highest, FILM_CRF for the masters, FILM_ZONES more for x264 in tier h
S=${FILM_WORK:?set FILM_WORK to the work folder}; F=$(cd "$(dirname "$0")" && pwd); cd "$S"; mkdir -p fin
C=${FILM_CUTS:-$S/edit/cuts_v1.txt}; J=${FILM_PIECES:-$F/pieces.json}; Z=${FILM_ZONES-:zones=2544,2904,b=1.25}; A=$S/audio/mix.wav; L=$S/out/layers.bin; B=$S/out/blank.bin; V=$S/out/layers_v.bin; N="nice -n 5"; log() { echo "$(date +%H:%M:%S) $*" >> fin/log.txt; }
AQ="aq-mode=3:aq-strength=0.8:deblock=-1,-1:psy-rd=1.0,0.15:qcomp=0.65:bframes=5:ref=4"; CL="aq-mode=3:aq-strength=0.9:psy-rd=0.9,0.08:qcomp=0.65:bframes=6:ref=4"
CM="-pix_fmt yuv420p -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -video_track_timescale 24000 -movflags +faststart"
times() { python3 -c "import json; print(','.join('%.4f' % max(0, (round(x[0] * 24) - .4) / 24) for x in json.load(open('$J'))['segments']))"; }
rate() { local q; for q in $FILM_KBPS; do [ "${q%%=*}" = "$1" ] && { q=${q#*=}; echo "${q/:/ }"; return; }; done; echo "$2 $3"; }   # rate <tier> <kbps> <max> : unless the film sets its own
two() { # two <in> <kbps> <max> <out> <preset> [key frame times] [more for x264] [size] : two passes over the whole film
  local K=(); [ -n "$6" ] && K=(-force_key_frames "$6"); [ -n "$8" ] && K+=(-vf "scale=${8/x/:}:flags=lanczos+accurate_rnd")
  $N ffmpeg -v error -y -i $1 -an -c:v libx264 -preset $5 -b:v ${2}k -maxrate ${3}k -bufsize $((2*$3))k -g ${GOP:-48} -keyint_min $((${GOP:-48}/2)) "${K[@]}" -flags +cgop -x264-params "$CL$7" -pix_fmt yuv420p -pass 1 -passlogfile $4.log -f null - && $N ffmpeg -v error -y -i $1 -an -c:v libx264 -preset $5 -b:v ${2}k -maxrate ${3}k -bufsize $((2*$3))k -g ${GOP:-48} -keyint_min $((${GOP:-48}/2)) "${K[@]}" -flags +cgop -x264-params "$CL$7" -pass 2 -passlogfile $4.log $CM $4.part.mp4 && mv $4.part.mp4 $4; }
[ -f fin/web_a.m4a ] || { ffmpeg -v error -y -i $A -af "atrim=start_sample=1024,asetpts=PTS-STARTPTS" -c:a aac -b:a 192k fin/web_a.m4a; ffmpeg -v error -y -i $A -af "atrim=start_sample=1024,asetpts=PTS-STARTPTS" -c:a aac -b:a 112k fin/web_s.m4a; }
case $1 in
 hz) [ -f fin/hz.mp4 ] || $N python3 $F/master.py $S/cuts $C $B bin/finish fin/hz.mp4 crf=9 grain=0 preset=veryfast work=fin/w_hz jobs=${2:-4} && log hz $(stat -c %s fin/hz.mp4);;
 h) [ -f fin/h_v.mp4 ] || two fin/hz.mp4 $(rate h 2950 14000) fin/h_v.mp4 slow "$(times)" "$Z"; ffmpeg -v error -y -i fin/h_v.mp4 -i fin/web_a.m4a -map 0:v -map 1:a -c copy -video_track_timescale 24000 -movflags +faststart fin/h.mp4 && log h $(stat -c %s fin/h.mp4);;
 mz) [ -f fin/mz.mp4 ] || $N python3 $F/master.py $S/cuts $C $B bin/finish fin/mz.mp4 crf=9 grain=0 preset=veryfast size=1280x536 work=fin/w_mz jobs=${2:-4} && log mz $(stat -c %s fin/mz.mp4);;
 mt) [ -f fin/mt.mp4 ] || $N python3 $F/master.py $S/cuts $C $L bin/finish fin/mt.mp4 crf=9 grain=0 preset=veryfast size=1280x536 work=fin/w_mt jobs=${2:-4} && log mt $(stat -c %s fin/mt.mp4);;
 m) [ -f fin/m_v.mp4 ] || two fin/mz.mp4 $(rate m 1400 3600) fin/m_v.mp4 slow "$(times)"; ffmpeg -v error -y -i fin/m_v.mp4 -i fin/web_a.m4a -map 0:v -map 1:a -c copy -video_track_timescale 24000 -movflags +faststart fin/m.mp4 && log m $(stat -c %s fin/m.mp4);;
 s) [ -f fin/s_v.mp4 ] || two fin/mz.mp4 $(rate s 480 1600) fin/s_v.mp4 slow; ffmpeg -v error -y -i fin/s_v.mp4 -i fin/web_s.m4a -map 0:v -map 1:a -c copy -video_track_timescale 24000 -movflags +faststart fin/small.mp4 && log small $(stat -c %s fin/small.mp4);;
 r) [ -f fin/r_v.mp4 ] || two fin/mt.mp4 $(rate r 790 2600) fin/r_v.mp4 slow; ffmpeg -v error -y -i fin/r_v.mp4 -i $A -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -video_track_timescale 24000 -movflags +faststart -metadata title=0.000127 fin/repo.mp4 && log repo $(stat -c %s fin/repo.mp4);;
 master) [ -f fin/master.mp4 ] || $N python3 $F/master.py $S/cuts $C $L bin/finish fin/master.mp4 audio=$A crf=${FILM_CRF:-24} grain=.7 preset=medium x264="$AQ" abr=320 work=fin/w_ma jobs=${2:-4} && log master $(stat -c %s fin/master.mp4);;
 ut) [ -f fin/up_t.mp4 ] || $N python3 $F/master.py $S/cuts_v $C $V bin/finish fin/up_t.mp4 frame=1080x1920 crf=9 grain=0 preset=veryfast size=720x1280 work=fin/w_ut jobs=${2:-4} && log ut $(stat -c %s fin/up_t.mp4);;
 ur) [ -f fin/up_r.mp4 ] || two fin/up_t.mp4 $(rate ur 790 2600) fin/up_r.mp4 slow; ffmpeg -v error -y -i fin/up_r.mp4 -i $A -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -video_track_timescale 24000 -movflags +faststart -metadata title=0.000127 fin/up_repo.mp4 && log ur $(stat -c %s fin/up_repo.mp4);;
 uf) [ -f fin/up_f.mp4 ] || $N python3 $F/master.py $S/cuts_v $C $B bin/finish fin/up_f.mp4 frame=1080x1920 crf=9 grain=0 preset=veryfast work=fin/w_uf jobs=${2:-4} && log uf $(stat -c %s fin/up_f.mp4);;
 u) [ -f fin/up_u.mp4 ] || GOP=24 two fin/up_f.mp4 $(rate u 3400 12000) fin/up_u.mp4 medium "$(times)"; ffmpeg -v error -y -i fin/up_u.mp4 -i fin/web_a.m4a -map 0:v -map 1:a -c copy -video_track_timescale 24000 -movflags +faststart fin/u.mp4 && log u $(stat -c %s fin/u.mp4);;
 uz) [ -f fin/up_z.mp4 ] || $N python3 $F/master.py $S/cuts_v $C $B bin/finish fin/up_z.mp4 frame=1080x1920 crf=9 grain=0 preset=veryfast size=720x1280 work=fin/w_uz jobs=${2:-4} && log uz $(stat -c %s fin/up_z.mp4);;
 v) [ -f fin/up_v.mp4 ] || GOP=24 two fin/up_z.mp4 $(rate v 1600 5000) fin/up_v.mp4 slow "$(times)"; ffmpeg -v error -y -i fin/up_v.mp4 -i fin/web_a.m4a -map 0:v -map 1:a -c copy -video_track_timescale 24000 -movflags +faststart fin/v.mp4 && log v $(stat -c %s fin/v.mp4);;
 sv) [ -f fin/up_s.mp4 ] || two fin/up_z.mp4 $(rate sv 480 1600) fin/up_s.mp4 slow "" "" 576x1024; ffmpeg -v error -y -i fin/up_s.mp4 -i fin/web_s.m4a -map 0:v -map 1:a -c copy -video_track_timescale 24000 -movflags +faststart fin/small_v.mp4 && log small_v $(stat -c %s fin/small_v.mp4);;
 um) [ -f fin/up_master.mp4 ] || $N python3 $F/master.py $S/cuts_v $C $V bin/finish fin/up_master.mp4 frame=1080x1920 audio=$A crf=${FILM_CRF:-25} grain=.7 preset=medium x264="$AQ" abr=320 work=fin/w_um jobs=${2:-4} && log um $(stat -c %s fin/up_master.mp4);;
esac
