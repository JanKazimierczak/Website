#!/bin/bash
# The public site only uses the encoded videos. These are offline build tools.
set -eu -o pipefail
cd "$(dirname "$0")/../.."
mkdir -p tmp/cut assets/engine
clang++ -O3 -std=c++17 -fobjc-arc -framework Metal -framework Foundation scripts/engine/render.mm -o tmp/cut/render

encode() {
    local name="$1" width="$2" height="$3" start="$4" frames="$5" steps="$6" target="$7" crf="$8"
    # Two shutter samples per frame and a spatial downsample keep the narrow,
    # highly reflective surfaces and fine turbulent detail from shimmering.
    tmp/cut/render "$width" "$height" "$start" "$frames" 60 "$steps" |
      ffmpeg -v error -y -f rawvideo -s "${width}x${height}" -pix_fmt rgba -r 60 -i - \
        -vf "tmix=frames=2,select='mod(n,2)',setpts=N/(30*TB),scale=${target}:flags=lanczos:out_color_matrix=bt709" \
        -colorspace bt709 -color_trc bt709 -color_primaries bt709 -r 30 -c:v libx264 \
        -preset slow -crf "$crf" -g 45 -pix_fmt yuv420p -movflags +faststart -an "tmp/cut/$name.mp4"
    cp "tmp/cut/$name.mp4" "assets/engine/$name.mp4"
}
case "${1:-all}" in
    all|film) encode ignition 2304 1296 0 900 178 1920:1080 22 ;;
esac
case "${1:-all}" in
    all|mobile) encode portrait 1152 1920 0 900 164 864:1440 23 ;;
esac
