#!/bin/sh
# sh crop.sh in.png out.png WxH+X+Y [zoom]  : a zoomed crop (nearest neighbour)
magick "$1" -crop "$3" +repage -filter point -resize "${4:-400}%" "$2"
