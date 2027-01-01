#!/bin/bash
# Does the next version of the app read what this one kept, without a question?
# Two programs with other bytes, signed as the app is (package/build.sh), in a keychain
# of their own. For a machine nobody sits at: a question would wait for an answer (10 s).
#   keychain.sh <examples/secret, built>
set -uo pipefail
t=$(mktemp -d); k="$t/check.keychain-db"; before=$(security default-keychain | tr -d ' "')
trap 'security default-keychain -s "$before"; security delete-keychain "$k"; rm -rf "$t"' EXIT
security create-keychain -p check "$k"; security unlock-keychain -p check "$k"; security set-keychain-settings "$k"
security list-keychains -d user -s "$k" "$before"; security default-keychain -s "$k"
limited() { perl -e 'alarm 10; exec @ARGV' "$@" 2>&1 || echo "no answer in 10 s, or an error ($?)"; }
sign() { codesign --force --sign - --identifier "$2" ${3:+"-r=$3"} "$1" 2>&1; codesign -dvv "$1" 2>&1 | grep -E '^CDHash'; }
own='designated => identifier "com.mumecockpit.check"'
for how in plain named; do
  echo "== $how"
  for v in one two; do cp "$1" "$t/$v"; done
  # (Other bytes: the second has another flag in its signature's own page.)
  if [ $how = named ]; then sign "$t/one" com.mumecockpit.check "$own"; codesign --force --sign - --options runtime --identifier com.mumecockpit.check "-r=$own" "$t/two" 2>&1; codesign -dvv "$t/two" 2>&1 | grep ^CDHash
  else sign "$t/one" one.check; sign "$t/two" two.check; fi
  limited "$t/one" write "kept by $how one"
  echo "the same reads: $(limited "$t/one" read)"
  echo "the next reads: $(limited "$t/two" read)"
  echo "the next writes: $(limited "$t/two" write "by two")"
  security delete-generic-password -a /check "$k" > /dev/null 2>&1
done
