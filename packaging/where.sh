# Where the build tools are: in ~/.cache or, since 2026-12-25, beside Luma on the big drive. Sourced by the build scripts.
found() { for d in "$@"; do [ ! -d "$d" ] || { (cd "$d" && pwd -P); return; }; done; echo "Build tools not found: $1" >&2; return 1; }
up=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
luma_tools() { found "${DBS_TOOLS:-$HOME/.cache/lumacast-build}" "$up/Luma/LumaCast/LumaCast-Build"; }
android_sdk() { found "${DBS_ANDROID:-$HOME/.cache/lumabeam-android/sdk}" "$up/Luma/LumaPort/LumaPort-Android/sdk"; }
