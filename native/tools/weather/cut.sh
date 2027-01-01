#!/bin/bash
# cut.sh <out.mp4>: rows "file|from|seconds|words" on stdin, one film for a phone, each part with its words
o=$1; t=$(mktemp -d); i=0
while IFS='|' read -r f ss d w; do i=$((i+1)); ffmpeg -nostdin -y -loglevel error -ss $ss -t $d -i "$f" -vf "scale=1080:676:force_original_aspect_ratio=decrease,pad=1080:676:(ow-iw)/2:(oh-ih)/2,fps=30,setsar=1,drawtext=text='$w':x=24:y=h-60:fontsize=36:fontcolor=white@0.8" -an -c:v libx264 -crf 20 -preset fast -pix_fmt yuv420p $t/$i.mp4 && echo "file '$t/$i.mp4'" >> $t/l; done
ffmpeg -y -loglevel error -f concat -safe 0 -i $t/l -c copy -movflags +faststart "$o"; rm -r $t; ffprobe -v error -show_entries format=duration -of csv=p=0 "$o"
