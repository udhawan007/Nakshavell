#!/bin/bash
set -eu
cd "$(dirname "$0")"
app="build/Nakshavell.app/Contents"
mkdir -p build/obj "$app/MacOS" "$app/Resources"
for name in swedate swehouse swejpl swemmoon swemplan sweph swephlib swecl swehel; do
  clang -O2 -c "vendor/libswe/$name.c" -o "build/obj/$name.o"
done
clang -O2 -Ivendor/libswe -c src/engine.c -o build/obj/engine.o
swiftc -O -module-cache-path build/module-cache -import-objc-header src/engine.h src/Workspace.swift src/Atlas.swift src/Chart.swift src/main.swift build/obj/*.o -lsqlite3 -o "$app/MacOS/Nakshavell"
ditto assets "$app/Resources"
cp vendor/libswe/LICENSE "$app/Resources/Swiss-Ephemeris-LICENSE.txt"
# Package the local, relocatable CPython and numerical libraries with the app.
python_root="$(research-runtime/bin/python -c 'import sys; print(sys.base_prefix)')"
if [[ ! -x "$app/Resources/python/bin/python3.11" ]]; then
  ditto "$python_root" "$app/Resources/python"
fi
site="$app/Resources/python/lib/python3.11/site-packages"
for item in research-runtime/lib/python3.11/site-packages/*; do
  name="$(basename "$item")"
  case "$name" in PyQt6*|pyqt*|pikepdf*|PIL|pillow*|lxml*|__pycache__) continue;; esac
  if [[ ! -e "$site/$name" ]]; then ditto "$item" "$site/$name"; fi
done
cp Info.plist "$app/Info.plist"
codesign --force --sign - "build/Nakshavell.app"
