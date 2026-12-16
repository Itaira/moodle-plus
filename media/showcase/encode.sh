#!/bin/zsh
# encode.sh <frames-dir> <out.mp4>
ffmpeg -v error -y -f concat -safe 0 -i "$1/list.ffconcat" -vf "fps=60,scale=1920:1080:flags=lanczos,format=yuv420p" -c:v libx264 -preset slow -crf 15 -tune animation -movflags +faststart -color_primaries bt709 -color_trc bt709 -colorspace bt709 "$2"
