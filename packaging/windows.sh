#!/usr/bin/env bash
# Runs inside the SDK, from the project's folder: one program for every Windows PC from Windows 7 on, with 32 or 64 bits.
#   windows.sh <cache folder> <folder with MinGW's bin>
set -euo pipefail
rust=/usr/lib/sdk/rust-stable root=$1/sysroot
export PATH="$root/bin:$PATH" CARGO_TARGET_DIR=$1/win RUSTC_BOOTSTRAP=1
export CARGO_TARGET_I686_WIN7_WINDOWS_GNU_RUSTFLAGS="-Zunstable-options -Cpanic=immediate-abort --cfg windows_raw_dylib --cfg bare -Cdlltool=$2/x86_64-w64-mingw32-dlltool \
-Clinker=$rust/lib/rustlib/x86_64-unknown-linux-gnu/bin/rust-lld -Clinker-flavor=gnu-lld -Lnative=$root/empty"
exec cargo build --release --target i686-win7-windows-gnu
