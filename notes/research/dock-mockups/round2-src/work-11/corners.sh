#!/bin/sh
# corners.sh <dir> <shot> : the four corners of the game's frame in "all docks", 8x, as one picture
cd "$1" || exit 1; S=${3:-1}
c() { magick "$2.png" -crop $((120*S))x$((90*S))+$(($3*S))+$(($4*S)) +repage -filter point -resize $((800/S))% "zz-$1.png"; }
c tl "$2" 310 80; c tr "$2" 1050 80; c bl "$2" 310 690; c br "$2" 1050 680
magick zz-tl.png zz-tr.png +append \( zz-bl.png zz-br.png +append \) -append "z-$2-corners.png"; rm zz-*.png
