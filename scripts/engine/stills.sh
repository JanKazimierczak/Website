#!/bin/bash
# Keep the entry and exit images pixel-aligned with the motion on both layouts.
set -eu -o pipefail
cd "$(dirname "$0")/../.."
mkdir -p tmp/cut
stills() {
    local source="$1" first="$2" last="$3" width="$4"
    ffmpeg -v error -y -i "assets/engine/$source.mp4" -vf "scale=$width:-1" -frames:v 1 "tmp/cut/$first.png"
    ffmpeg -v error -y -sseof -0.034 -i "assets/engine/$source.mp4" -frames:v 1 "tmp/cut/$last.png"
    cwebp -quiet -q 84 "tmp/cut/$first.png" -o "assets/engine/$first.webp"
    cwebp -quiet -q 92 "tmp/cut/$last.png" -o "assets/engine/$last.webp"
}
case "${1:-all}" in
    all|desktop) stills ignition opening poster 1440 ;;
esac
case "${1:-all}" in
    all|phone) stills portrait opening-phone end-phone 744 ;;
esac
