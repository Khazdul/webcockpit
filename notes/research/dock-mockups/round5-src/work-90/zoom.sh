#!/bin/sh
# usage: sh work-90/zoom.sh NN query name geometry   (geometry in 1x css px: WxH+X+Y), shoots at scale 2 and crops
N=$1; W=work-$N
node shot.mjs "$W/page.html?v=$N&$2" $W z-$3 --scale 2 >/dev/null
G=$4; w=${G%%x*}; r=${G#*x}; h=${r%%+*}; r=${r#*+}; x=${r%%+*}; y=${r#*+}
magick $W/z-$3.png -crop $((w*2))x$((h*2))+$((x*2))+$((y*2)) +repage $W/z-$3.png
echo $W/z-$3.png
