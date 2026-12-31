#!/usr/bin/env bash
# Runs inside the SDK. The SDK's Rust has no Windows library, so this makes it from the source that comes with Rust.
# Nothing is downloaded. It is made again by itself when the SDK brings another version of Rust.
#   sysroot.sh <cache folder>
set -euo pipefail
rust=/usr/lib/sdk/rust-stable root=$1/sysroot t=x86_64-pc-windows-gnu
now=$($rust/bin/rustc -vV)
[ "$(cat "$root/version" 2>/dev/null || true)" != "$now" ] || exit 0
echo "Making the Windows library for $($rust/bin/rustc --version)"
new=$1/sysroot.new work=$1/sysroot.work src=$rust/lib/rustlib/src/rust/library
rm -rf "${1:?}/sysroot.new" "${1:?}/sysroot.work"; mkdir -p "$new/lib/rustlib/$t/lib" "$work/src"
printf '[package]\nname = "seed"\nversion = "0.0.0"\nedition = "2021"\n[workspace]\n[profile.release]\npanic = "abort"\n' > "$work/Cargo.toml"; echo '#![no_std]' > "$work/src/lib.rs"
( cd "$work"; export RUSTC=$rust/bin/rustc RUSTC_BOOTSTRAP=1 CARGO_HOME=$work/home CARGO_TARGET_DIR=$work/target CARGO_NET_OFFLINE=true
  export RUSTFLAGS="--remap-path-prefix=$HOME=/home/user -Cembed-bitcode=yes" # the app is optimised as a whole and needs this
  $rust/bin/cargo build --release --target $t -Zbuild-std=std,panic_abort \
    --config 'source.crates-io.replace-with="std"' --config "source.std.directory=\"$src/vendor\""
  for o in rsbegin rsend; do $rust/bin/rustc --target $t --emit=obj -O -o "$new/lib/rustlib/$t/lib/$o.o" "$src/rtstartup/$o.rs"; done )
find "$work/target/$t/release" \( -name 'lib*.rlib' -o -name 'lib*.rmeta' \) ! -name 'libseed*' -exec cp {} "$new/lib/rustlib/$t/lib/" \;
ln -s $rust/lib/rustlib/x86_64-unknown-linux-gnu $rust/lib/rustlib/src "$new/lib/rustlib/"
printf '%s\n' "$now" > "$new/version"
rm -rf "${1:?}/sysroot" "${1:?}/sysroot.work"; mv "$new" "$root"
# What was compiled with the library before this one does not fit any more.
rm -rf "${1:?}/win/$t" "${1:?}/win/release"
