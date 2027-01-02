#!/bin/bash
# Installs the .paf.exe with Wine as the PortableApps.com menu does, runs it, and updates it: portableapps.sh <file.paf.exe> <empty work folder>
# Their installer asks nothing only while the menu runs beside it, so a stand-in with the menu's name runs here (made with NSIS, for this test only).
# Nothing outside the work folder changes. Wine is not Windows: the window itself (Edge or Chrome) needs a real one.
. "$(dirname "$0")/../packaging/where.sh"; nsis=$(luma_tools)/nsis/usr
paf=$(readlink -f "$1") work=$(readlink -f "$2") id=DisplayBoardStudioPortable bad=0
[ -z "$WINE" ] || export PATH="$WINE:$PATH" # Steam's Wine is no good here: their installer, also in PortableApps.com's own files, often waits in it for ever
command -v wine > /dev/null || { echo "Wine not found (set WINE=/folder)"; exit 1; }
export WINEPREFIX=$work/wine WINEDEBUG=-all WINEDLLOVERRIDES="mscoree,mshtml,winemenubuilder.exe="; unset DISPLAY WAYLAND_DISPLAY
C=$WINEPREFIX/drive_c app=$WINEPREFIX/drive_c/PortableApps/$id; mkdir -p "$WINEPREFIX"
say() { if [ "$1" = 0 ]; then echo "ok    $2"; else echo "FAIL  $2"; bad=1; fi; }
timeout 90 wine wineboot -u > /dev/null 2>&1; mkdir -p "$C/PortableApps"
mkdir -p "$C/PortableApps/PortableApps.com"; cat > "$work/menu.nsi" <<E
Target x86-unicode
Name menu
OutFile "$C/PortableApps/PortableApps.com/PortableAppsPlatform.exe"
RequestExecutionLevel user
SilentInstall silent
VIProductVersion 1.0.0.0
VIAddVersionKey ProductName "PortableApps.com Platform"
VIAddVersionKey CompanyName "PortableApps.com"
VIAddVersionKey FileDescription "stand-in for a test"
VIAddVersionKey FileVersion 1
VIAddVersionKey LegalCopyright -
Section
Sleep 400000
SectionEnd
E
NSISDIR=$nsis/share/nsis "$nsis/bin/makensis" -V2 "$work/menu.nsi"; wine "$C/PortableApps/PortableApps.com/PortableAppsPlatform.exe" > /dev/null 2>&1 & sleep 2
install() { timeout 30 wine "$paf" '/DESTINATION=C:\PortableApps\' /AUTOCLOSE=true /HIDEINSTALLER=true /SILENT=true > /dev/null 2>&1; }
begin() { wine "$app/$id.exe" --no-window > "$work/url" 2>/dev/null & for i in $(seq 60); do url=$(grep -m1 -o 'http://127[^[:space:]]*' "$work/url"); [ -n "$url" ] && return; sleep .3; done; }
files() { (cd "$C/users" && find . -type f | sort); } # from there: the work folder may have the app's name
files > "$work/before"
install; say $? "installs without questions"
[ -f "$app/$id.exe" ] && [ -f "$app/help.html" ] && [ -f "$app/App/AppInfo/appinfo.ini" ] && [ -f "$app/App/AppInfo/appicon_128.png" ] && [ -d "$app/Data" ]; say $? "folder as in PortableApps.com Format"
begin; [ "$(curl -s -m5 -o /dev/null -w '%{http_code}' "$url")" = 200 ]; say $? "starts and gives its page"
curl -s -m5 --data-binary '{"v":1,"shows":[{"id":"x","name":"Mine","slides":[]}]}' "${url}api/save" > /dev/null; grep -q Mine "$app/Data/shows.json" 2>/dev/null; say $? "keeps boards in Data"
install; [ $? != 0 ] && [ -f "$app/App/DisplayBoardStudio/DisplayBoardStudio.exe" ]; say $? "is not replaced while it runs"
timeout 20 wine taskkill /f /im DisplayBoardStudio.exe > /dev/null 2>&1; sleep 1
sha256sum < "$app/Data/shows.json" > "$work/sum"; touch "$app/App/old-file"
install && [ ! -e "$app/App/old-file" ] && [ "$(sha256sum < "$app/Data/shows.json")" = "$(cat "$work/sum")" ]; say $? "an update keeps the boards"
begin; curl -s -m5 "${url}api/load" | grep -q Mine; say $? "opens the boards again"
timeout 20 wine taskkill /f /im DisplayBoardStudio.exe > /dev/null 2>&1; sleep .5
files | diff "$work/before" - | grep -i 'display' ; [ $? = 1 ]; say $? "leaves nothing on the computer"
wine reg query 'HKCU\Software' /s 2>/dev/null | grep -qi 'display.\?board'; [ $? = 1 ]; say $? "leaves nothing in the registry"
timeout 20 wineboot -k > /dev/null 2>&1; exit $bad
