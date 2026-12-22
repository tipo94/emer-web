#!/bin/sh
# Usage: sh bake.sh [path/to/Ember] [output-directory]
set -eu
cd "$(dirname "$0")"
project="${1:-../../../Ember}"
out="${2:-assets}"
mkdir -p "$out"
"${CXX:-c++}" -std=c++20 -O3 -I"$project/Source/Ember" bake.cpp -lz -o bake
bake_set(){ ./bake "$project/Content" "$out" "$@"; }
bake_set dojo Forms/Summit.court
bake_set depths threshold
bake_set witch Cave
bake_set mountain Mountain MountainSky Cascades Eyrie Shrine
bake_set castle KeepSummit
bake_set sky SkyCourts SkyPalace SkyGates SkyBridges SkyBlossoms SkyCrags SkyClouds
bake_set final NightSpire NightEclipse
bake_set gloom GloomCourts GloomHalls GloomSky GloomLife
bake_set kiri '@4800,2000,8400' ValleySky ValleyGround ValleyRoads ValleyRidges ValleyHolds ValleyAki ValleyNara ValleyKeep ValleyCedars ValleyMaples ValleyOrchard ValleyGrove ValleyMeadows ValleyVerge ValleyFestival ValleyMarket ValleyBloom ValleyPeaks ValleyEast ValleyWest ValleyEnko ValleySaffron ValleyHemlock ValleyPasses SogenCourt ValleyBastion ValleyWater KiriWaters HuntCamps AkiMachiya1 AkiMachiya2 AkiMachiya3 AkiGates AkiPaving AkiStreets AkiTower
bake_set maple Introduction/Scenery/Maple.court
bake_set ashwood Forms/Ashwood.court
bake_set ayame AyameSky AyameRock AyameCourt AyameBay AyameGardens
bake_set fox FoxGlade FoxSky
bake_set wind WindSky WindRing
bake_set island TsuchiSky TsuchiRock TsuchiShrine
bake_set caldera CalderaSky CalderaRock CalderaShrine CalderaGarden AshenLife
bake_set pond PondCourt PondHorizon
sh relief.sh "$project" "$out"
