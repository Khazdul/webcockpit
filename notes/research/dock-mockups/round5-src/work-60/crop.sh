#!/bin/sh
# sh work-60/crop.sh <dir> <name> : zoomed crops of a shot (the Map, Spells/Group and Comm headings; the bottom-left corner).
D=$1; N=$2
magick $D/$N.png -crop 500x34+1100+186 -scale 300% $D/z-$N-map.png
magick $D/$N.png -crop 500x40+1100+516 -scale 300% $D/z-$N-spells.png
magick $D/$N.png -crop 500x34+1100+686 -scale 300% $D/z-$N-comm.png
