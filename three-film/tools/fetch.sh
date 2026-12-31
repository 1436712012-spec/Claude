#!/bin/sh
# Everything the film is made of that is not code: bodies, movement, one brush font, two voice models.
#
#   sh tools/fetch.sh ~/three-work      about 1.2 GB; run it again after a break, it only fetches what is missing
#   . ~/three-work/env                  then every command in the README works
set -eu
[ $# -eq 1 ] || { sed -n '2,5p' "$0"; exit 1; }
mkdir -p "$1"; W=$(cd "$1" && pwd)
get() { [ -s "$2" ] || { mkdir -p "$(dirname "$2")"; curl -fsSL --retry 4 -o "$2.part" "$1"; mv "$2.part" "$2"; echo "  $2"; }; }

echo "python packages"
[ -x "$W/venv/bin/python" ] || python3 -m venv "$W/venv"
"$W/venv/bin/pip" install -q numpy scipy numba pillow moderngl fast-simplification soundfile sherpa-onnx praat-parselmouth

echo "bodies: MakeHuman base mesh and shapes, CC0"
if [ ! -d "$W/mpfb2/src/mpfb/data" ]; then
  git clone -q --filter=blob:none --no-checkout https://github.com/makehumancommunity/mpfb2 "$W/mpfb2"
  git -C "$W/mpfb2" sparse-checkout set src/mpfb/data
  git -C "$W/mpfb2" checkout -q 30c159e4632ce72a6c0c6ec9650987cf432608cc
fi

echo "movement: CMU Graphics Lab Motion Capture Database, as BVH"
for c in 02_01 09_01 09_03 13_04 16_35 16_55 20_08 21_08 35_17 40_10 40_11 49_01 62_07 62_08 77_02 77_05 77_10 77_14 77_29 77_33 77_34 \
         79_04 79_25 79_26 79_27 79_90 80_05 80_09 80_20 80_34 81_05 81_06 82_05 82_08 91_05 91_07 91_08 91_09 91_15 91_16 91_18 91_24 91_25 91_26 91_32 \
         104_03 104_13 104_16 104_17 141_16; do
  d=$(printf '%03d' "$(echo "${c%_*}" | sed 's/^0*//')")
  get "https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/09a07f54f3bbb58797325f009282d0b2048a2871/data/$d/$c.bvh" "$W/mocap/$d/$c.bvh"
done

echo "brush font for the signs on the doors: Ma Shan Zheng, OFL"
get https://fonts.gstatic.com/s/mashanzheng/v18/NaPecZTRCLxvwo41b4gvzkXadObmCA.ttf "$W/fonts/MaShanZheng.ttf"
[ -f /usr/share/fonts/opentype/noto/NotoSerifCJK-Black.ttc ] || echo "  still needed: apt-get install fonts-noto-cjk fonts-noto-cjk-extra"

echo "voices: Kokoro 1.1 speaks, SenseVoice listens back"
model() { [ -d "$W/$1/$3" ] || { mkdir -p "$W/$1"; curl -fsSL --retry 4 "https://github.com/k2-fsa/sherpa-onnx/releases/download/$2/$3.tar.bz2" | tar -xjf - -C "$W/$1"; echo "  $3"; }; }
model dl_kokoro11 tts-models kokoro-multi-lang-v1_1
model dl_asr asr-models sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17

cat > "$W/env" <<END
. "$W/venv/bin/activate"
export RENDER="$W/render" ASSETS="$W" FONTS="$W/fonts" MOCAP="$W/mocap" MPFB_DATA="$W/mpfb2/src/mpfb/data" CAST_CACHE="$W/cast" VO="$W/vo" WALLA="$W/walla" LP_NUM_THREADS=1
END
mkdir -p "$W/render" "$W/cast" "$W/vo" "$W/walla"
echo "ready:  . $W/env"
