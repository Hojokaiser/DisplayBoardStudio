#!/bin/bash
# Installs, starts, updates and removes the normal Windows program with Wine: windows-setup.sh <file-setup.exe> <empty work folder>
# Wine has no real PowerShell, so the Start menu entry and the questions need a real Windows.
exe=$(readlink -f "$1") work=$(readlink -f "$2") bad=0
export PATH="${WINE:-$HOME/.local/share/Steam/steamapps/common/Proton - Experimental/files/bin}:$PATH"
command -v wine > /dev/null || { echo "Wine not found (set WINE=/folder)"; exit 1; }
export WINEPREFIX=$work/wine WINEDEBUG=-all WINEDLLOVERRIDES="mscoree,mshtml,winemenubuilder.exe="; unset DISPLAY WAYLAND_DISPLAY; mkdir -p "$WINEPREFIX"
say() { if [ "$1" = 0 ]; then echo "ok    $2"; else echo "FAIL  $2"; bad=1; fi; }
timeout 90 wine wineboot -u > /dev/null 2>&1; timeout 20 wine reg add 'HKCU\Software\Wine\Drivers' /v Graphics /d null /f > /dev/null 2>&1
key='HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\DisplayBoardStudio'
timeout 170 wine "$exe" /S > "$work/install.log" 2>&1; echo "note  installer ended with $?: $(tr '\r\n' '  ' < "$work/install.log" | cut -c1-90)"
app=$(find "$WINEPREFIX/drive_c/users" -name DisplayBoardStudio.exe | head -1); [ -n "$app" ] && cmp -s "$app" "$exe"; say $? "installs without questions"
wine reg query "$key" /v DisplayVersion 2>/dev/null | grep -q 20; say $? "is in Windows' list of apps"
begin() { : > "$work/url"; wine "$app" --no-window > "$work/url" 2>/dev/null & for i in $(seq 60); do url=$(grep -m1 -o 'http://127[^[:space:]]*' "$work/url"); [ -n "$url" ] && return; sleep .3; done; }
stop() { timeout 20 wine taskkill /f /im DisplayBoardStudio.exe > /dev/null 2>&1; sleep 1; }
begin; [ "$(curl -s -m5 -o /dev/null -w '%{http_code}' "$url")" = 200 ]; say $? "starts and gives its page"
curl -s -m5 --data-binary '{"v":1,"shows":[{"id":"x","name":"Mine","slides":[]}]}' "${url}api/save" > /dev/null; stop
timeout 170 wine "$exe" /S > /dev/null 2>&1; begin; curl -s -m5 "${url}api/load" | grep -q Mine; say $? "an update keeps the boards"; stop
timeout 90 wine "$app" --uninstall /S > /dev/null 2>&1; for i in $(seq 30); do [ -e "$app" ] || break; sleep .4; done
[ ! -e "$app" ] && ! wine reg query "$key" > /dev/null 2>&1; say $? "is removed completely"
grep -rqs Mine "$WINEPREFIX/drive_c/users" --include=shows.json; say $? "the boards stay when it is removed"
wineserver -k 2>/dev/null; exit $bad
