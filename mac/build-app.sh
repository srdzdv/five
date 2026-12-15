#!/bin/zsh
# Builds FIVE.app (a one-click launcher) on the Desktop from mac/launch.sh and assets/AppIcon.icns.
set -euo pipefail
cd "$(dirname "$0")/.."
APP=~/Desktop/FIVE.app
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp mac/launch.sh "$APP/Contents/MacOS/FIVE"; chmod +x "$APP/Contents/MacOS/FIVE"
cp assets/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
cat > "$APP/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleName</key><string>FIVE</string>
	<key>CFBundleDisplayName</key><string>FIVE</string>
	<key>CFBundleIdentifier</key><string>local.five-arena.launcher</string>
	<key>CFBundleVersion</key><string>1</string>
	<key>CFBundleShortVersionString</key><string>1.0</string>
	<key>CFBundlePackageType</key><string>APPL</string>
	<key>CFBundleExecutable</key><string>FIVE</string>
	<key>CFBundleIconFile</key><string>AppIcon</string>
	<key>LSUIElement</key><true/>
	<key>NSAppleEventsUsageDescription</key><string>FIVE opens the walking arena in Chrome, or switches to it if it is already open.</string>
</dict>
</plist>
EOF
codesign --force --sign - "$APP" >/dev/null 2>&1 || true   # ad-hoc signature so macOS runs it without complaint
touch "$APP"
echo "Built $APP"
