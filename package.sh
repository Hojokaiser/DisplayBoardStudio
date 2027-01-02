#!/usr/bin/env bash
# Makes the download files in dist/ from what ./build.sh built: Flatpak, AppImage, PortableApps.com .paf.exe, Windows installer, Microsoft Store package, Android APK.
set -euo pipefail
cd "$(dirname "$0")"
id=io.github.hojokaiser.DisplayBoardStudio v=$(cat VERSION) out=$PWD/dist name=DisplayBoardStudio
bin=$HOME/.cache/display-board-studio-build/release/display-board-studio
exe=$HOME/.cache/display-board-studio-build/win/i686-win7-windows-gnu/release/display-board-studio.exe
. packaging/where.sh; tools=$(luma_tools)/appimage-tools
if ./part.py | grep -q changed; then echo "Something changed since the last build: run ./build.sh --stamp first."; exit 1; fi
w=$(mktemp -d); trap 'rm -r "$w"' EXIT; chmod 755 "$w"; mkdir -p dist
flat() {
    local a=$w/flatpak
    flatpak build-init "$a" $id org.freedesktop.Sdk org.freedesktop.Platform 25.08
    install -Dm755 "$bin" "$a/files/bin/display-board-studio"
    install -Dm644 packaging/display-board-studio.png "$a/files/share/icons/hicolor/256x256/apps/$id.png"
    install -Dm644 ui/icon.svg "$a/files/share/icons/hicolor/scalable/apps/$id.svg"
    install -Dm644 packaging/$id.desktop -t "$a/files/share/applications"
    mkdir -p "$a/files/share/metainfo"
    sed "s/@VERSION@/$v/; s/@DATE@/$(cut -d. -f1-3 <<< "$v" | tr . -)/" packaging/$id.metainfo.xml > "$a/files/share/metainfo/$id.metainfo.xml"
    install -Dm644 LICENSE NOTICE ui/LICENSE-Inter.txt ui/licenses.txt -t "$a/files/share/licenses/$id"
    # org.freedesktop.Flatpak: opens the window with the PC's own Chrome, Chromium, Brave or Edge. dri: the BSFX component's effects run on the graphics card.
    flatpak build-finish "$a" --command=display-board-studio --share=network --device=dri --talk-name=org.freedesktop.Flatpak
    flatpak build-export "$w/repo" "$a" stable
    flatpak build-bundle --runtime-repo=https://dl.flathub.org/repo/flathub.flatpakrepo "$w/repo" "$out/$name-$v.flatpak" $id stable
}
appimage() {
    local a=$w/AppDir
    install -Dm755 "$bin" "$a/AppRun"; install -m644 packaging/display-board-studio.png "$a/$id.png"; install -m644 packaging/$id.desktop "$a/"
    install -Dm644 LICENSE NOTICE ui/LICENSE-Inter.txt ui/licenses.txt -t "$a/usr/share/licenses/display-board-studio"
    ARCH=x86_64 "$tools/appimagetool" --appimage-extract-and-run --no-appstream --comp zstd --runtime-file "$tools/runtime-x86_64" "$a" "$out/$name-$v-linux-x86_64.AppImage"
}
windows() {
    # For Windows: PortableApps.com Format. The folder goes into X:\PortableApps, or anywhere else.
    python3 packaging/portableapps.py "$w/paf/DisplayBoardStudioPortable" "$exe" "${exe%.exe}-portable.exe"
    local n=${NSIS:-$HOME/.cache/audiodeck-build/nsis/usr} paf=$w/paf/DisplayBoardStudioPortable
    NSISDIR=$n/share/nsis "$n/bin/makensis" -WX -V2 -DVERSION="$v" -DVERSION4="$(sed -n 's/^PackageVersion=\([0-9.]*\).*/\1/p' "$paf/App/AppInfo/appinfo.ini")" -DICON="$paf/App/AppInfo/appicon.ico" -DSOURCE="$paf" -DOUT="$out/DisplayBoardStudioPortable_${v}_English.paf.exe" packaging/portableapps/installer.nsi
    cp "$exe" "$out/$name-$v-windows-setup.exe"
    # Without the three values from Partner Center in identity.json the Store package is only a draft.
    mkdir "$w/store"; cp "$exe" "$w/store/DisplayBoardStudio.exe"; cp LICENSE "$w/store/LICENSE.txt"; cp NOTICE "$w/store/NOTICE.txt"; cp ui/licenses.txt ui/LICENSE-Inter.txt "$w/store/"
    local draft=; ! grep -q '""' packaging/store/identity.json || draft=-draft
    python3 packaging/store/msix.py pack "$w/store" "$v" "$out/$name-$v-microsoft-store$draft.msix"
}
source_code() { # named one by one, so that nothing private such as keys/ gets in
    tar --owner=0 --group=0 --exclude=__pycache__ --transform "s,^,$name-$v-source/," -czf "$out/$name-$v-source.tar.gz" .gitattributes .gitignore Cargo.lock Cargo.toml LICENSE NOTICE PLAN-PARTS.md README.md VERSION android build.rs build.sh docs effects package.sh packaging part.py seal.py src tests ui
}
# The web page in docs/ links to the files of this version.
sed -i -E "s/20[0-9]{2}(\.[0-9]{2}){4}/$v/g" docs/index.html docs/thanks/index.html
./part.py app # tells every copy, once docs/parts is pushed
source_code; flat > "$w/f.log" 2>&1 & f=$!; appimage > "$w/a.log" 2>&1 & a=$!; android/build.sh > "$w/d.log" 2>&1 & d=$!; windows
wait $d || { tail -20 "$w/d.log"; exit 1; }
wait $f || { cat "$w/f.log"; exit 1; }; wait $a || { tail -20 "$w/a.log"; exit 1; }
cd dist; sha256sum $name-"$v"* ${name}Portable_"$v"* > SHA256SUMS; ls -l
