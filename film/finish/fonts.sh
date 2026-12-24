#!/bin/bash
# Fetches the three typefaces (all SIL Open Font License) into build/fonts and prints the variables the scripts expect.
#   eval "$(film/finish/fonts.sh)"
D="$(cd "$(dirname "$0")/../.." && pwd)/build/fonts"; mkdir -p "$D"; cd "$D" || exit 1
P=node_modules/@expo-google-fonts
[ -d $P/ma-shan-zheng ] || npm install --silent --no-audit --no-fund --prefix "$D" @expo-google-fonts/noto-serif-sc @expo-google-fonts/cormorant-garamond @expo-google-fonts/ma-shan-zheng >&2
echo "export FONT_ZH='$D/$P/noto-serif-sc/500Medium/NotoSerifSC_500Medium.ttf'"
echo "export FONT_COL='$D/$P/noto-serif-sc/400Regular/NotoSerifSC_400Regular.ttf'"
echo "export FONT_EN='$D/$P/cormorant-garamond/500Medium/CormorantGaramond_500Medium.ttf'"
echo "export FONT_NUM='$D/$P/cormorant-garamond/400Regular/CormorantGaramond_400Regular.ttf'"
echo "export TITLE_FONT='$D/$P/ma-shan-zheng/400Regular/MaShanZheng_400Regular.ttf'"
