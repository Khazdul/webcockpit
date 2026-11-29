#!/bin/sh
# sh work-80/zoom.sh NN query name  -> work-NN/name@2.png plus crops (heading rows, joints)
n=$1; q=$2; name=$3
node shot.mjs "work-$n/page.html?v=$n&$q" work-$n "$name@2" --scale 2 >/dev/null
f=work-$n/$name@2.png
magick $f -crop 1000x260+2180+360 work-$n/$name-map.png
magick $f -crop 1000x200+2180+1020 work-$n/$name-spells.png
magick $f -crop 1000x200+2180+1360 work-$n/$name-comm.png
magick $f -crop 400x400+2050+0 work-$n/$name-top.png
magick $f -crop 400x300+2050+1500 work-$n/$name-bot.png
