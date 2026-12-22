#!/bin/sh
set -eu
cd "$(dirname "$0")"
src="${EMBER_SOURCE:-../../../Ember/Source/Ember}"
linker="${WASM_LD:-$(command -v wasm-ld || true)}"
if [ -z "$linker" ]; then
 for candidate in "$HOME"/Library/Android/sdk/build-tools/*/lld; do
  if [ -x "$candidate" ]; then linker="$candidate"; fi
 done
fi
if [ -z "$linker" ]; then echo "Set WASM_LD to wasm-ld or lld" >&2; exit 1; fi
clang++ -target wasm32-freestanding -mcpu=mvp -mno-bulk-memory -std=c++17 -ffp-contract=off -fno-exceptions -fno-rtti -fno-threadsafe-statics -nostdlib -O3 -Icompat -I"$src" -c bridge.cpp -o bridge.o
if [ "$(basename "$linker")" = lld ]; then set -- -flavor wasm; else set --; fi
"$linker" "$@" --no-entry --export=cloth --export=initMatch --export=advance --export=heroPoseBuffer --export=resetHeroPose --export=sampleHeroPose --export=leap --export=evade --export=option --export=cameraLimit --export=startChapter --export=pressKey --export=interact --export=equip --export=retry --export=heal --allow-undefined -z stack-size=1048576 --strip-all bridge.o -o pending.wasm
mv pending.wasm ember.wasm
