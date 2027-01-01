#!/bin/bash
# A link that dies without closing, with every packet dropped: in a network of
# its own (a user namespace), so nothing of the machine's is touched and no
# root is needed. Some two minutes. TARGET=... : the build's folder.
cd "$(dirname "$0")/../../../app" || exit 1
PATH=$HOME/.cargo/bin:$PATH
bin=$(cargo test --offline --release ${TARGET:+--target-dir "$TARGET"} --bin mumecockpit --no-run --message-format=json 2> /dev/null | python3 -c "
import json,sys
for l in sys.stdin:
    j=json.loads(l)
    if j.get('executable') and j.get('profile',{}).get('test'): print(j['executable'])" | tail -1)
[ -x "$bin" ] || { echo 'FAIL no test program'; exit 1; }
unshare -Urn bash -c 'ip link set lo up && exec "$0" --ignored --nocapture a_link_that_dies' "$bin"
