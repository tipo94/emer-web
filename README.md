# Ember · Voice of the Beasts

Open `dist/index.html` in a recent browser with WebGL 2 and DecompressionStream. Keep the whole `dist` folder together. If your browser restricts local files, run `python3 -m http.server 8080 -d dist` from this folder and open `http://localhost:8080`.

This edition adapts Ember to 11 story chapters, nine optional beast hunts and a training hall. It uses the game's character animations, scenery, music and combat logic. Chapters replace the continuous world, branching timelines and cinematic sequences of the Unreal project. The browser keeps its own checkpoints and settings. Changing the site address or browser creates a separate save.

## Play

Choose English or French on the title screen. Play with a keyboard and mouse, a standard controller or touch controls in landscape orientation.

| Action | Keyboard and mouse |
| --- | --- |
| Move and look | WASD, ZQSD or arrows, drag to look |
| Run | Hold Shift |
| Jump, climb, double jump | Space, press again in the air |
| Glide after Tenrai | Hold Space |
| Punch or kick | J and K for punches, U and I for kicks |
| Guard and evade | G and L |
| Interact, heal, select an element | E, H, V |
| Pause | Esc |

## Publish on Untasked

Attach all three ZIPs in `upload` to one agent message. Ask the agent to follow `PUBLISH.txt` inside `Ember.zip` and prepare a Games preview for your review. Each archive is below 20 MiB. The two scenery archives belong in separate directories. See `PUBLISH.txt` for their exact destinations.

If working directly from this folder, use `dist` as the static site root and `index.html` as its entry point. The metadata is in `source_manifest.json`. The Dockerfile is an alternative for a container deployment on port 8080. No external assets or runtime package installation are needed.

Before publishing, start the siege, enter Ashwood Pass, reload a checkpoint and open the training hall in the hosted preview. Check audio after the first click and test controls on your target devices.

## Edit and test

Use Node.js 22 or later. Run these commands from the web folder.

```sh
npm install
npm run build
npm test
python3 tools/package.py
```

Keep `dist` when rebuilding. Its HTML, CSS, artwork, audio and packed meshes are part of the project. The normal build bundles `src/main.js` into `dist/ember.js`. The test replays the campaign and hunts on Easy, checks checkpoints and validates static file references and sizes. Packaging verifies the extracted game against every file in `dist`.

## Refresh native data

The shipped data is ready to use. Only run this section when updating from a matching native Ember project in the adjacent `Ember` folder. This takes Clang with the wasm32 target, wasm-ld or lld, C++20, zlib, FFmpeg and the installed Node dependencies. Set `WASM_LD` if needed.

```sh
sh tools/sim/build.sh
python3 tools/emit.py tools/sim/ember.wasm src/sim.js
node tools/compare.mjs tools/sim/ember.wasm
python3 tools/cast/pack.py tools/cast/assets
sh tools/stage/bake.sh
node tools/build.mjs tools/cast/assets tools/stage/assets
npm test
python3 tools/package.py
```

The intermediate WebAssembly module is used for conversion and comparison only. The site runs JavaScript. Audio tracks come from `Ember/Content/Introduction/Score` and use the same stems in `dist/audio` with stereo MP3 encoding at 44.1 kHz.
