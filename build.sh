#!/usr/bin/env bash
# Builds Display Board Studio for Linux and Windows. Needs no downloads:
# uses LumaCast's build setup (Rust from the Freedesktop SDK Flatpak, MinGW-w64, downloaded packages).
#   ./build.sh            build
#   ./build.sh --stamp    the same, with the current time as the new version
set -euo pipefail
cd "$(dirname "$0")"
. packaging/where.sh; cache=$(luma_tools)
here=$PWD target=$HOME/.cache/display-board-studio-build
[ "${1:-}" = --stamp ] && date +%Y.%m.%d.%H.%M > VERSION
[ "${1:-}" != --stamp ] || ./part.py stamp # before compiling: the numbers go into the program
./seal.py check # the credit file must be as its maker sealed it
python3 packaging/components.py # the BSFX component as Luma & Sonus Studio last packed it
mkdir -p "$target"
python3 packaging/licenses.py "$cache" # stops if a library is not royalty-free
if command -v node >/dev/null; then packaging/shorten.js "$target/short"; else rm -rf "${target:?}/short"; fi # smaller, when the tools for it are here
flatpak run --user --no-documents-portal --filesystem="$here" --filesystem="$cache" --filesystem="$target" --env=FLATPAK_ENABLE_SDK_EXT=rust-stable \
    --command=bash org.freedesktop.Sdk//25.08 -c "
    . '$cache/tools/env.sh'; export CARGO_TARGET_DIR='$target' CARGO_NET_OFFLINE=true; cd '$here'
    packaging/sysroot.sh '$target' '$cache/mingw/bin' || exit 1
    export DBS_TOOLS='$cache' RUSTC='$here/packaging/rustc' DBS_SYSROOT='$target/sysroot' DBS_UI='$target/short'
    # Side by side, each in its own folder.
    packaging/windows.sh '$target' '$cache/mingw/bin' & w=\$!
    cargo build --release && wait \$w"
ls -l "$target"/release/display-board-studio "$target"/win/i686-win7-windows-gnu/release/display-board-studio.exe
