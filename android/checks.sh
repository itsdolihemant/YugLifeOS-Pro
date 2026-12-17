#!/usr/bin/env bash
# Install the freshly built APK on an emulator, measure how long the first frame
# takes, walk the setup, and photograph the dashboard and the Vault asking for the
# password again. Run by the build workflow inside the emulator step.
set -uo pipefail

PKG=in.yugtools.yuglifepro
APK=out/yuglifeos-pro-2.0.1.apk
PIN=735194
mkdir -p out/shots
fail=0

ui() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb exec-out cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null
}

shot() {
  adb exec-out screencap -p > "out/shots/$1.png"
  echo "shot: $1"
}

# tap the centre of the first node whose text matches the pattern
tap_text() {
  ui
  local xy
  xy=$(python3 - "$1" <<'PY'
import re, sys
pat = re.compile(sys.argv[1], re.I)
try:
    data = open('/tmp/ui.xml', encoding='utf-8', errors='replace').read()
except Exception:
    sys.exit(1)
for node in re.finditer(r'<node[^>]*>', data):
    tag = node.group(0)
    text = re.search(r'text="([^"]*)"', tag)
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    if not text or not bounds:
        continue
    if not pat.search(text.group(1)):
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 <= x1 or y2 <= y1:
        continue
    print((x1 + x2) // 2, (y1 + y2) // 2)
    break
PY
)
  if [ -z "$xy" ]; then
    echo "tap_text: no match for $1"
    return 1
  fi
  echo "tap [$1] at $xy"
  adb shell input tap $xy
  sleep 2
  return 0
}

# tap a little below a label, where its input sits
tap_below() {
  ui
  local xy
  xy=$(python3 - "$1" "$2" <<'PY'
import re, sys
pat = re.compile(sys.argv[1], re.I)
below = int(sys.argv[2])
try:
    data = open('/tmp/ui.xml', encoding='utf-8', errors='replace').read()
except Exception:
    sys.exit(1)
for node in re.finditer(r'<node[^>]*>', data):
    tag = node.group(0)
    text = re.search(r'text="([^"]*)"', tag)
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    if not text or not bounds:
        continue
    if not pat.search(text.group(1)):
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    print((x1 + x2) // 2, y2 + below)
    break
PY
)
  if [ -z "$xy" ]; then
    echo "tap_below: no match for $1"
    return 1
  fi
  echo "tap below [$1] at $xy"
  adb shell input tap $xy
  sleep 1
  return 0
}

echo "=== install ==="
if adb install -r -t "$APK" >/dev/null 2>&1; then
  echo "PASS: the APK installed"
else
  echo "FAIL: the APK did not install"
  fail=1
fi
adb shell pm list packages | grep -q "$PKG" && echo "PASS: the package is on the phone" || { echo "FAIL: package missing"; fail=1; }

echo "=== cold start: time to the first painted frame ==="
adb shell am force-stop "$PKG"
adb logcat -c
COLD=$(adb shell am start -W -n "$PKG/.SplashActivity" | tr -d '\r')
echo "$COLD"
sleep 18
COLD_LOG=$(adb logcat -d -s YugSplash:I | tr -d '\r' | tail -2)
echo "$COLD_LOG"
shot 1-cold-start

ui
if grep -qiE 'password|passcode|Set your|Create|Skip' /tmp/ui.xml; then
  echo "PASS: the first screen rendered"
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

echo "=== warm start: back to the app from the background ==="
adb shell input keyevent KEYCODE_HOME
sleep 3
adb logcat -c
adb shell am start -W -n "$PKG/.SplashActivity" | tr -d '\r'
sleep 6
adb logcat -d -s YugSplash:I | tr -d '\r' | tail -2
shot 2-warm-start

echo "=== the setup walk ==="
tap_below '^Password$' 90 && adb shell input text "$PIN"
sleep 1
tap_below '^Type it again$' 90 && adb shell input text "$PIN"
sleep 1
shot 3-setup-filled
tap_text '^Continue$'
sleep 3
shot 4-setup-step2
# step 2 asks a security question: pick the default and type an answer
tap_below 'Answer' 80 && adb shell input text "sweep"
sleep 1
tap_text '^Continue$'
sleep 3
shot 5-setup-step3
# step 3 shows the recovery code: confirm it is saved, then continue
tap_text 'saved|I have|I wrote' || tap_below 'recovery' 120
sleep 1
tap_text '^Continue$' || tap_text '^(Done|Finish|Open|Start)$'
sleep 4
shot 6-dashboard

ui
if grep -qiE 'Net Worth|This Month|Good (morning|evening|afternoon)|Dashboard' /tmp/ui.xml; then
  echo "PASS: the dashboard rendered after setup"
else
  echo "NOTE: the dashboard text was not in the dump; see shot 6"
fi

echo "=== the Vault asks for the password again ==="
tap_text '^Tools$' || tap_text 'menu|Menu'
sleep 2
shot 7-tools
tap_text 'Vault'
sleep 3
shot 8-vault-prompt
ui
if grep -qiE 'password|Password' /tmp/ui.xml; then
  echo "PASS: the Vault asked for the password"
else
  echo "NOTE: no password prompt seen on the Vault screen; see shot 8"
fi
tap_below 'Password|password' 90 || true
adb shell input text "$PIN"
sleep 1
tap_text '^(Open|Continue|Unlock)$'
sleep 3
shot 9-vault-open

echo "=== version ==="
adb shell dumpsys package "$PKG" | grep -oE 'versionName=[0-9.]+' | head -1
adb shell dumpsys package "$PKG" | grep -oE 'versionCode=[0-9]+' | head -1
echo "APK bytes: $(stat -c%s "$APK")"
echo "APK sha256: $(sha256sum "$APK" | awk '{print $1}')"

echo "result: $fail (0 means every required check passed)"
exit $fail
