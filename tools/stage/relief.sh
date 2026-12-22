#!/bin/sh
set -eu
cd "$(dirname "$0")"
project="${1:-../../../Ember}"
out="${2:-assets}"
mkdir -p "$out"
# Bake the neutral-centered value channels in one 512px repeating map.
ffmpeg -v error -y -i "$project/Art/Scenery/Slate.png" -i "$project/Art/Scenery/Cypress.png" -i "$project/Art/Scenery/Canopy.png" -i "$project/Art/Scenery/Loam.png" -filter_complex '[0:v]extractplanes=r,scale=512:512[s];[1:v]extractplanes=r,scale=512:512[c];[2:v]extractplanes=r,scale=512:512[b];[3:v]extractplanes=r,scale=512:512[l];[c][b][s][l]mergeplanes=0x00102030:format=gbrap,format=rgba' -frames:v 1 -f rawvideo "$out/relief.bin"
