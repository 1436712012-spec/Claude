#!/bin/bash
# Fetches the open-licensed (OFL/Apache) typefaces used by the film, one per era, in parallel.
cd "$(dirname "$0")/../assets/fonts" || exit 1
get(){ # name  css-family
  [ -s "$1.ttf" ] && return
  url=$(curl -sS --max-time 30 "https://fonts.googleapis.com/css2?family=$2" | grep -oE 'https://[^)]+\.ttf' | head -1)
  [ -n "$url" ] && curl -sS --max-time 60 -o "$1.ttf" "$url" && echo "ok $1" || echo "FAIL $1"
}
export -f get
while read -r n f; do echo "$n $f"; done <<'L' | xargs -P 8 -L 1 bash -c 'get "$0" "$1"'
MaShan Ma+Shan+Zheng
ZhiMang Zhi+Mang+Xing
LiuJian Liu+Jian+Mao+Cao
SerifBlack Noto+Serif+SC:wght@900
SerifMed Noto+Serif+SC:wght@500
SansBlack Noto+Sans+SC:wght@900
SansMed Noto+Sans+SC:wght@500
XiaoWei ZCOOL+XiaoWei
KuaiLe ZCOOL+KuaiLe
HuangYou ZCOOL+QingKe+HuangYou
Fraktur UnifrakturCook:wght@700
PressStart Press+Start+2P
Cinzel Cinzel:wght@700
Fell IM+Fell+English:ital@1
Bangers Bangers
Limelight Limelight
Tangerine Tangerine:wght@700
Yuji Yuji+Mai
Pixel DotGothic16
Mono VT323
L
ls -la
