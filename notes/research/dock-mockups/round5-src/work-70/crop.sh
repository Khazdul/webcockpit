#!/bin/bash
# bash work-70/crop.sh NN: crops of the 2x glass-hover shot (headings, edge) for a close look
cd "$(dirname "$0")/../work-$1" || exit 1
magick glass-hover2.png -crop 1000x560+2180+0 +repage c-top.png
magick glass-hover2.png -crop 1000x500+2180+1000 +repage c-mid.png
magick glass-hover2.png -crop 600x400+2000+1300 +repage c-edge.png
