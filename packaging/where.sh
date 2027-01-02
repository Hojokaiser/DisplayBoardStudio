# Where the build tools are: in ~/.cache or, since 2026-12-25, beside Luma on the big drive. Sourced by the build scripts.
found() { for d in "$@"; do [ ! -d "$d" ] || { (cd "$d" && pwd -P); return; }; done; echo "Build tools not found: $1" >&2; return 1; }
up=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
luma_tools() { found "${DBS_TOOLS:-$HOME/.cache/lumacast-build}" "$up/Luma/LumaCast/LumaCast-Build"; }
android_sdk() { found "${DBS_ANDROID:-$HOME/.cache/lumabeam-android/sdk}" "$up/Luma/LumaPort/LumaPort-Android/sdk"; }
# Where building and testing may write: $DBS_WORK, else the folder Working beside Claude on the big drive, else ~/.cache.
work_dir() { if [ -n "${DBS_WORK:-}" ]; then echo "$DBS_WORK"; elif [ -d "$up/../Working" ]; then echo "$(cd "$up/../Working" && pwd -P)/DisplayBoardStudio"; else echo "$HOME/.cache/display-board-studio-build"; fi; }
temp_here() { export TMPDIR=$(work_dir)/tmp; mkdir -p "$TMPDIR"; } # temporary files too
