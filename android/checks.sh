#!/usr/bin/env bash
# Install the freshly built APK on an emulator, open it, and check that it really
# rendered the bundled app. Run by the build workflow inside the emulator step.
set -uo pipefail

PKG=in.yugtools.yuglifepro
APK=out/yuglifeos-pro-2.0.0.apk
mkdir -p out/shots
fail=0

ui() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb exec-out cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null
}

echo "=== install ==="
if adb install -r -t "$APK" >/dev/null 2>&1; then
  echo "PASS: the APK installed"
else
  echo "FAIL: the APK did not install"
  fail=1
fi
adb shell pm list packages | grep -q "$PKG" && echo "PASS: the package is on the phone" || { echo "FAIL: package missing"; fail=1; }

echo "=== first launch ==="
adb shell am force-stop "$PKG"
adb shell am start -W -n "$PKG/.SplashActivity" >/dev/null 2>&1
sleep 16
adb exec-out screencap -p > out/shots/1-first-screen.png
ui
if grep -qiE 'password|passcode|Set your|Create|Skip' /tmp/ui.xml; then
  echo "PASS: the app rendered its first screen"
else
  echo "FAIL: nothing recognisable on the first screen"
  fail=1
fi
if grep -qiE 'Webpage not available|net::ERR|Aw, Snap|ERR_FILE' /tmp/ui.xml; then
  echo "FAIL: the WebView could not load the bundled page"
  fail=1
else
  echo "PASS: no WebView load error"
fi

echo "=== the app on screen (first 20 texts) ==="
grep -oE 'text="[^"]+"' /tmp/ui.xml | head -20

echo "=== version ==="
adb shell dumpsys package "$PKG" | grep -oE 'versionName=[0-9.]+' | head -1
adb shell dumpsys package "$PKG" | grep -oE 'versionCode=[0-9]+' | head -1
echo "APK bytes: $(stat -c%s "$APK")"
echo "APK sha256: $(sha256sum "$APK" | awk '{print $1}')"
echo "=== what the first screen asks (all texts) ==="
grep -oE 'text="[^"]+"' /tmp/ui.xml | sed 's/^text="//; s/"$//' | head -12

echo "=== second launch, from a cold start ==="
adb shell am force-stop "$PKG"
adb shell am start -W -n "$PKG/.SplashActivity" >/dev/null 2>&1
sleep 14
adb exec-out screencap -p > out/shots/2-second-launch.png
ui
if grep -qiE 'Webpage not available|net::ERR|Aw, Snap|ERR_FILE' /tmp/ui.xml; then
  echo "FAIL: the second launch could not load the bundled page"
  fail=1
else
  echo "PASS: the second launch loaded the app"
fi

echo "result: $fail (0 means every required check passed)"
exit $fail
