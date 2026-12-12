# Portfolio opening

The opening runs once on arrival. A perspective camera begins inside the fictional engine, follows the gas front and arcs outside to show the long exhaust plume. The last image becomes the homepage artwork. Scrolling or pressing Escape reveals the page immediately. Internal navigation, history restores, anchor links, data-saving mode and reduced motion bypass the sequence.

The pictures are original. SpaceX [test photography](https://commons.wikimedia.org/wiki/File:Raptor-test-9-25-2016.jpg) and [this side view](https://cdn.wccftech.com/wp-content/uploads/2020/07/SPACEX-RAPTOR-STATIC-FIRE-2019.jpg) informed the color progression and the luminous, pointed regions in the plume. The lighting and motion are artistic interpretations. No physical measurements or engineering conclusions should be inferred.

## Rebuilding the imagery

Only the files under `assets/engine` are required at runtime. To regenerate the desktop and portrait animations on a Mac with Metal, Xcode command line tools, FFmpeg with libx264 and cwebp, run these commands from the repository root.

```sh
bash scripts/engine/render.sh
bash scripts/engine/stills.sh
```

The first command renders two shutter samples per output frame and downscales them to 30 fps. The second extracts matching first and last frames. Bump the asset versions in the page and stylesheet when republishing.

The Metal code runs offline. The browser decodes only the selected orientation. The audio in `assets/orbit/sound.js` is synthesized on request and follows the animation clock. Keep its cue times aligned with the camera shot.

Use `npm run dev` to preview at [localhost](http://127.0.0.1:4173/). Check both layouts before running `npm test`, `npm run build` and `npm run test:production`.
