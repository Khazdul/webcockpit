#!/bin/sh
# sh work-NN/crops.sh NN out.png "name shot WxH+X+Y" ... : a montage of zoomed crops
N=$1; OUT=$2; shift 2; L=""
for c in "$@"; do set -- $c; magick work-$N/$2.png -crop $3 +repage -filter point -resize ${Z:-500}% work-$N/z/$1.png; L="$L work-$N/z/$1.png"; done
magick montage $L -tile 3x -geometry +4+4 -background '#444' $OUT
