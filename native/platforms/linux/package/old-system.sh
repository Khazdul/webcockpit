#!/bin/bash
# Builds the program on an old system, in docker: glibc 2.28 (2018), so it runs on every desktop Linux
# still kept up. old-system.sh <folder for cargo's work>; the rest is cargo's (the environment's MUMECOCKPIT_VERSION
# goes along). The tools are this machine's, with their folders in the same places.
set -e
root=$(cd "$(dirname "$0")/../../../.." && pwd) target=$(realpath -m "$1")
IMAGE=quay.io/pypa/manylinux_2_28_x86_64
node=$(dirname "$(dirname "$(realpath "$(command -v node)")")") cargo=${CARGO_HOME:-$HOME/.cargo} rustup=${RUSTUP_HOME:-$HOME/.rustup}
mkdir -p "$target"
docker run --rm -u "$(id -u):$(id -g)" -v "$root:$root" -v "$target:$target" -v "$node:$node:ro" -v "$cargo:$cargo" -v "$rustup:$rustup" \
  -e HOME=/tmp -e CARGO_HOME="$cargo" -e RUSTUP_HOME="$rustup" ${MUMECOCKPIT_VERSION:+-e MUMECOCKPIT_VERSION="$MUMECOCKPIT_VERSION"} \
  -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0='*' -w "$root/native/app" $IMAGE \
  bash -c "export PATH=$node/bin:$cargo/bin:\$PATH; cargo build --release --locked --target-dir '$target'"
newest=$(objdump -T "$target/release/mumecockpit" | grep -o 'GLIBC_[0-9.]*' | sort -Vu | tail -1)
echo "needs $newest"
[ "$(printf '%s\n' GLIBC_2.28 "$newest" | sort -V | tail -1)" = GLIBC_2.28 ]
