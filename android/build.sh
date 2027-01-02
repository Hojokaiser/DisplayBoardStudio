#!/usr/bin/env bash
# Makes dist/DisplayBoardStudio-<version>-android.apk for phones, tablets and Android TV (Android 7 and newer). Downloads nothing.
# Needs android.jar and build-tools (packaging/where.sh finds them); runs inside the Freedesktop SDK with openjdk17.
#   ./build.sh classes   only compiles, for android/test.sh
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); top=$(dirname "$here")
. "$top/packaging/where.sh"; sdk=${SDK:-$(android_sdk)} out=$(work_dir)/android
if [ -z "${INSIDE:-}" ]; then
    mkdir -p "$out"; short=$(dirname "$out")/short
    if command -v node >/dev/null; then "$top/packaging/shorten.js" "$short"; else rm -rf "${short:?}"; fi
    exec flatpak run --user --no-documents-portal --filesystem="$top" --filesystem="$sdk:ro" --filesystem="$(dirname "$out")" --env=FLATPAK_ENABLE_SDK_EXT=openjdk17 \
        --env=INSIDE=1 --env=DBS_WORK="$(dirname "$out")" --env=SDK="$sdk" --env=HOME="$HOME" --command=bash org.freedesktop.Sdk//25.08 "$here/build.sh" "$@"
fi
export PATH=/usr/lib/sdk/openjdk17/bin:$PATH JAVA_HOME=/usr/lib/sdk/openjdk17/jvm/openjdk-17
tools=$sdk/build-tools jar=$sdk/android.jar api=24 version=$(cat "$top/VERSION")
rm -rf "${out:?}"/* && mkdir -p "$out/gen" "$out/assets" "$out/classes" && cd "$out"
if [ "${1:-}" = classes ]; then
    javac -Xlint:all,-options,-serial,-try --release 8 -d classes "$here"/java/io/github/hojokaiser/displayboardstudio/{Core,Pack,Parts,Screens,Net,Till,Watch}.java "$here/test/Pc.java"; exit
fi
cp "$top"/ui/* assets/; [ ! -d ../short ] || cp ../short/*.js assets/ # shorter copies of the same scripts
cp "$top/LICENSE" "$top/NOTICE" assets/; cp "$top/VERSION" assets/version.txt
"$tools/aapt2" compile --dir "$here/res" -o res.zip
IFS=. read -r y mo d h mi <<< "$version"
"$tools/aapt2" link -o base.apk -I "$jar" --manifest "$here/AndroidManifest.xml" --min-sdk-version $api --target-sdk-version 34 \
    --version-name "$version" --version-code $(($(date -u -d "$y-$mo-$d $h:$mi" +%s) / 60)) --java gen -A assets res.zip
javac -source 8 -target 8 -bootclasspath "$jar:$tools/core-lambda-stubs.jar" -Xlint:-options -d classes $(find "$here/java" gen -name '*.java')
"$tools/d8" --release --min-api $api --lib "$jar" --output . $(find classes -name '*.class')
zip -q base.apk classes.dex
"$tools/zipalign" -f 4 base.apk aligned.apk
# Android wants every app signed. Without a key in keys/, this makes a new one of your own: nobody needs the maker's key to compile the app.
# Android only installs an update that is signed with the same key as before, so keep the folder keys/ safe and private.
key=$top/keys/android.keystore pass=$top/keys/android.password
if [ ! -f "$key" ]; then
    mkdir -p -m 700 "$top/keys"; (umask 077; head -c 24 /dev/urandom | base64 | tr -d '/+=\n' > "$pass")
    (umask 077; keytool -genkeypair -keystore "$key" -storepass:file "$pass" -alias app -dname "CN=Display Board Studio" -keyalg RSA -keysize 4096 -validity 10950 2> /dev/null)
fi
mkdir -p "$top/dist"; apk=$top/dist/DisplayBoardStudio-$version-android.apk
"$tools/apksigner" sign --ks "$key" --ks-pass file:"$pass" --v4-signing-enabled false --out "$apk" aligned.apk
"$tools/apksigner" verify --print-certs --min-sdk-version $api "$apk" | head -2
"$tools/aapt2" dump badging "$apk" | grep -E '^package|Sdk|launchable|leanback|permission'
ls -l "$apk"
