#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
python3 qa/make_window_check.py
app=build/qa/WindowCheck.app/Contents
mkdir -p "$app/MacOS"
ln -sfn "$PWD/build/Nakshavell.app/Contents/Resources" "$app/Resources"
cp Info.plist "$app/Info.plist"
/usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier local.jyotishdesk.test' "$app/Info.plist"
swiftc -O -module-cache-path build/module-cache -import-objc-header src/engine.h src/Atlas.swift src/Workspace.swift src/Chart.swift build/qa/main.swift build/obj/*.o -lsqlite3 -o "$app/MacOS/Nakshavell"
