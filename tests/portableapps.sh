#!/bin/bash
# Installs the .paf.exe with Wine as the PortableApps.com menu does, runs it, and updates it: portableapps.sh <file.paf.exe> <empty work folder>
# Nothing outside the work folder changes. Wine is not Windows: the window itself (Edge or Chrome) needs a real one.
paf=$(readlink -f "$1") work=$(readlink -f "$2") id=DisplayBoardStudioPortable bad=0
export PATH="${WINE:-$HOME/.local/share/Steam/steamapps/common/Proton - Experimental/files/bin}:$PATH"
command -v wine > /dev/null || { echo "Wine not found (set WINE=/folder)"; exit 1; }
export WINEPREFIX=$work/wine WINEDEBUG=-all WINEDLLOVERRIDES="mscoree,mshtml,winemenubuilder.exe="; unset DISPLAY WAYLAND_DISPLAY
C=$WINEPREFIX/drive_c app=$WINEPREFIX/drive_c/PortableApps/$id; mkdir -p "$WINEPREFIX"
say() { if [ "$1" = 0 ]; then echo "ok    $2"; else echo "FAIL  $2"; bad=1; fi; }
timeout 90 wine wineboot -u > /dev/null 2>&1; timeout 20 wine reg add 'HKCU\Software\Wine\Drivers' /v Graphics /d null /f > /dev/null 2>&1; mkdir -p "$C/PortableApps"
install() { timeout 170 wine "$paf" '/DESTINATION=C:\PortableApps\' /SILENT=true > /dev/null 2>&1; }
begin() { wine "$app/$id.exe" --no-window > "$work/url" 2>/dev/null & for i in $(seq 60); do url=$(grep -m1 -o 'http://127[^[:space:]]*' "$work/url"); [ -n "$url" ] && return; sleep .3; done; }
find "$C/users" -type f | sort > "$work/before"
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
find "$C/users" -type f | sort | diff "$work/before" - | grep -i 'display' ; [ $? = 1 ]; say $? "leaves nothing on the computer"
wine reg query 'HKCU\Software' /s 2>/dev/null | grep -qi 'display.\?board'; [ $? = 1 ]; say $? "leaves nothing in the registry"
wineserver -k 2>/dev/null; exit $bad
