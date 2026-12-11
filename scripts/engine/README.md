# Engine ignition

The homepage plays a silent 12-second H.264 loop. The Metal shader draws an original, fictional engine using a moving cutaway view, procedurally shaded metal, and volumetric fire. The geometry and timing are artistic choices. The optional audio comes from `assets/orbit/sound.js`.

To reproduce the master from the repository root on a Mac with Metal, Xcode command line tools and FFmpeg with libx264, run the following commands. No renderer is needed for normal site builds.

```sh
mkdir -p tmp/engine
clang++ -O3 -std=c++17 -fobjc-arc -framework Metal -framework Foundation scripts/engine/render.mm -o tmp/engine/render
tmp/engine/render 1792 0 360 30 252 | ffmpeg -v error -y -f rawvideo -s 1792x1792 -pix_fmt rgba -r 30 -i - -vf "scale=1280:1280:flags=lanczos:out_color_matrix=bt709" -colorspace bt709 -color_trc bt709 -color_primaries bt709 -c:v libx264 -preset fast -crf 17 -g 20 -pix_fmt yuv420p -movflags +faststart -an tmp/engine/master.mp4
ffmpeg -y -i tmp/engine/master.mp4 -c:v libx264 -crf 21 -preset slow -pix_fmt yuv420p -movflags +faststart -g 30 -an assets/engine/ignition.mp4
```

The poster is a WebP still from 5.85 seconds. Keep the playback controls at 30 fps if changing the loop. To test seeking, use a server with HTTP byte-range support.
