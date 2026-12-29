# Apex Rush – 3D racing game

TypeScript and WebGL 2 (GLSL ES 3.00), with its own renderer. No game engine, no three.js, no image or
model files: cars, scenery and textures are all made by the code when the game loads.

## Put it on your website
1. Upload the whole `apex-rush` folder and keep the structure (`index.html`, `css/`, `js/`).
2. Open `https://your-site.com/apex-rush/`.
3. To embed it: `<iframe src="/apex-rush/" style="width:100%;height:100vh;border:0" allow="fullscreen; autoplay"></iframe>`

`src/` and `tsconfig.json` are only needed for editing. To try it locally, run `python3 -m http.server`
inside the folder and open http://localhost:8000.

## Requirements
A browser with WebGL 2 and float colour buffers. Multiplayer loads PeerJS from unpkg.com when you open it;
single player needs nothing from outside.

## Controls
Arrows or WASD drive, Space drifts, Shift is nitro, C changes camera, R resets the car, P or Esc pauses.
Gamepads work. Phones get on-screen buttons.

## New in the driving
- Press the gas just as the "1" ends for a perfect start.
- Follow a car closely for a slipstream. A long drift gives a short boost.
- Your best lap on each track is saved in the browser, with a live time difference against it.

## Graphics
Ultra, High (default on computers) and Low (default on phones) are on the menu. If frames are slow, the
game renders fewer pixels first; if you have not picked a level yourself, it then steps down a level.
The game is limited to 60 fps.

Address options: `?stats=1` shows frame rate, draw calls and triangles; `?gfx=0|1|2` forces Ultra, High or
Low; `?fps=120` raises the frame limit (`?fps=0` removes it); `?mp=0` hides multiplayer.

## Editing
Edit the files in `src/`, then run `tsc -p tsconfig.json` (TypeScript 6), which writes `js/`. Do not edit
`js/` by hand. After changing anything, raise the `?v=` numbers in `index.html` so browsers fetch new copies.

| File | What is in it |
|---|---|
| `core.ts` | vector and matrix maths, WebGL helpers |
| `shaders.ts` | all GLSL: materials, shadows, reflections, clouds, fog, bloom, particles |
| `textures.ts` | generated material textures, normal maps, sign boards |
| `geometry.ts`, `models.ts` | mesh building, the car and the scenery |
| `world.ts` | track layouts (`TR`), road, terrain, instanced scenery |
| `renderer.ts` | quality levels (`QUALITY`) and the frame |
| `particles.ts`, `audio.ts` | smoke, sparks, skid marks; engine sound |
| `game.ts`, `net.ts` | physics, AI, camera, HUD; multiplayer |
