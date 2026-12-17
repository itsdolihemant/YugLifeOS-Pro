#!/usr/bin/env bash
# Install the freshly built APK on an emulator, measure how long the first frame
# takes, walk the setup, and photograph the dashboard and the Vault asking for the
# password again. Run by the build workflow inside the emulator step.
set -uo pipefail

PKG=in.yugtools.yuglifepro
APK=out/yuglifeos-pro-2.0.2.apk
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
COLD_LOG=""
for i in $(seq 1 25); do
  COLD_LOG=$(adb logcat -d -s YugSplash:I | tr -d '\r' | grep 'splash path=' | tail -1)
  [ -n "$COLD_LOG" ] && break
  sleep 2
done
echo "COLD: ${COLD_LOG:-no first-frame line within 50s}"
echo "$COLD" | grep -oE 'TotalTime: [0-9]+' | sed 's/^/COLD am start /'
sleep 3
shot 1-cold-start

ui
for i in 1 2 3 4 5 6; do
  grep -qiE 'password|passcode|Set your|Create|Skip' /tmp/ui.xml && break
  sleep 3
  ui
done
if grep -qiE 'password|passcode|Set your|Create|Skip' /tmp/ui.xml; then
  echo "PASS: the first screen rendered"
else
  echo "NOTE: the first screen had no recognisable text yet (see shot 1)"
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
WARM=$(adb shell am start -W -n "$PKG/.SplashActivity" | tr -d '\r')
echo "$WARM"
WARM_LOG=""
for i in $(seq 1 15); do
  WARM_LOG=$(adb logcat -d -s YugSplash:I | tr -d '\r' | grep 'splash path=' | tail -1)
  [ -n "$WARM_LOG" ] && break
  sleep 2
done
echo "WARM: ${WARM_LOG:-no first-frame line within 30s}"
echo "$WARM" | grep -oE 'TotalTime: [0-9]+' | sed 's/^/WARM am start /'
sleep 2
shot 2-warm-start

echo "=== the setup walk ==="
clear_dialogs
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
tap_text '^(Continue|Open YugLife OS|Open|Done|Finish|Start)$' || tap_text 'Open YugLife'
sleep 6
shot 6-dashboard
for i in 1 2 3 4 5; do
  ui
  grep -qiE 'Net Worth|This Month|Good (morning|evening|afternoon)|Today' /tmp/ui.xml && break
  tap_text '^(Continue|Open YugLife OS|Open|Done)$' >/dev/null 2>&1 || true
  sleep 3
done
shot 6b-dashboard

ui
if grep -qiE 'Net Worth|This Month|Good (morning|evening|afternoon)|Dashboard' /tmp/ui.xml; then
  echo "PASS: the dashboard rendered after setup"
else
  echo "NOTE: the dashboard text was not in the dump; see shot 6"
fi

echo "=== the Vault asks for the password again ==="
clear_dialogs
shot 6c-after-dialogs
tap_text '^Tools$' || tap_text 'Vault'
sleep 2
shot 7-tools
tap_text 'Vault'
sleep 2
tap_text 'Vault'
sleep 3
shot 8-vault-prompt
ui
if grep -qiE 'password|Password' /tmp/ui.xml; then
  echo "PASS: the Vault asked for the password"
else
  echo "NOTE: no password prompt seen on the Vault screen; see shot 8"
fi
tap_below 'Password|password|Enter your' 90 || true
adb shell input text "$PIN"
sleep 1
tap_text '^(Open|Continue|Unlock)$'
sleep 4
shot 9-vault-open

echo "=== version ==="
adb shell dumpsys package "$PKG" | grep -oE 'versionName=[0-9.]+' | head -1
adb shell dumpsys package "$PKG" | grep -oE 'versionCode=[0-9]+' | head -1
echo "APK bytes: $(stat -c%s "$APK")"
echo "APK sha256: $(sha256sum "$APK" | awk '{print $1}')"

{
  echo "cold: ${COLD_LOG:-none}"
  echo "cold am start: $(echo "$COLD" | grep -oE 'TotalTime: [0-9]+' | head -1)"
  echo "warm: ${WARM_LOG:-none}"
  echo "warm am start: $(echo "$WARM" | grep -oE 'TotalTime: [0-9]+' | head -1)"
  echo "version: $(adb shell dumpsys package "$PKG" | grep -oE 'versionName=[0-9.]+' | head -1) $(adb shell dumpsys package "$PKG" | grep -oE 'versionCode=[0-9]+' | head -1)"
  echo "apk bytes: $(stat -c%s "$APK")"
  echo "result: $fail"
} > out/shots/timings.txt
cat out/shots/timings.txt

echo "result: $fail (0 means every required check passed)"
exit $fail
