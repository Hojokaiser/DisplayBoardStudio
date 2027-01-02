#!/usr/bin/env bash
# Runs inside the SDK. The SDK's Rust has no Windows library, so this makes it from the source that comes with Rust: for 32-bit
# Windows 7 and newer, which every Windows PC can run, made small, and without Microsoft's C library (see src/bare.rs).
# Nothing is downloaded. It is made again by itself when the SDK brings another version of Rust, or when this script changes.
#   sysroot.sh <cache folder> <folder with MinGW's bin>
set -euo pipefail
rust=/usr/lib/sdk/rust-stable root=$1/sysroot t=i686-win7-windows-gnu mingw=$2
now="$($rust/bin/rustc -vV) $(cksum < "$0")"
[ "$(cat "$root/version" 2>/dev/null || true)" != "$now" ] || exit 0
echo "Making the Windows library for $($rust/bin/rustc --version)"
new=$1/sysroot.new work=$1/sysroot.work src=$rust/lib/rustlib/src/rust/library
rm -rf "${1:?}/sysroot.new" "${1:?}/sysroot.work"; mkdir -p "$new/lib/rustlib/$t/lib" "$new/bin" "$new/empty" "$work/src"
printf '[package]\nname = "seed"\nversion = "0.0.0"\nedition = "2021"\n[workspace]\n[profile.release]\nopt-level = "z"\n' > "$work/Cargo.toml"; echo '#![no_std]' > "$work/src/lib.rs"
( cd "$work"; export RUSTC=$rust/bin/rustc RUSTC_BOOTSTRAP=1 CARGO_HOME=$work/home CARGO_TARGET_DIR=$work/target CARGO_NET_OFFLINE=true
  # The app is optimised as a whole and needs the bitcode.
  export RUSTFLAGS="--remap-path-prefix=$HOME=/home/user --remap-path-prefix=$1=/build -Cembed-bitcode=yes -Zunstable-options -Cpanic=immediate-abort -Cdlltool=$mingw/x86_64-w64-mingw32-dlltool"
  $rust/bin/cargo build --release --target $t -Zbuild-std=std,panic_abort -Zbuild-std-features=optimize_for_size,compiler-builtins-mem,windows_raw_dylib \
    --config 'source.crates-io.replace-with="std"' --config "source.std.directory=\"$src/vendor\"" )
find "$work/target/$t/release" \( -name 'lib*.rlib' -o -name 'lib*.rmeta' \) ! -name 'libseed*' -exec cp {} "$new/lib/rustlib/$t/lib/" \;
ln -s $rust/lib/rustlib/x86_64-unknown-linux-gnu $rust/lib/rustlib/src "$new/lib/rustlib/"
# Rust names these to the linker in any case, but nothing comes out of them.
for l in msvcrt mingwex mingw32 gcc gcc_eh pthread user32 kernel32; do printf '!<arch>\n' > "$new/empty/lib$l.a"; done
# MinGW for 64 bits can write the icon and version for 32 bits too.
printf '#!/bin/sh\nexec "%s/x86_64-w64-mingw32-windres" -F pe-i386 "$@"\n' "$mingw" > "$new/bin/windres"; printf '#!/bin/sh\nexec "%s/x86_64-w64-mingw32-ar" "$@"\n' "$mingw" > "$new/bin/ar"; chmod +x "$new"/bin/*
printf '%s\n' "$now" > "$new/version"
rm -rf "${1:?}/sysroot" "${1:?}/sysroot.work"; mv "$new" "$root"
# What was compiled with the library before this one does not fit any more.
rm -rf "${1:?}/win"
