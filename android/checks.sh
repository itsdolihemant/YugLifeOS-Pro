#!/usr/bin/env bash
# Install the freshly built APK on an emulator, measure how long the first frame
# takes, prove the location and notification bridge on a real install, walk the
# setup, and photograph the dashboard and the Vault.
#
# The pm grant calls below are the harness saving taps: a person still gets the
# app's own permission ask at first open. Everything else is the app as shipped.
set -uo pipefail

PKG=in.yugtools.yuglifepro
APK=out/yuglifeos-pro-2.0.3.apk
PIN=735194
mkdir -p out/shots
fail=0

ui() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb exec-out cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null
}

shot() {
  adb exec-out screencap -p > "out/shots/$1.png" 2>/dev/null
  # a screencap that comes back empty is not a picture: take it again before moving on
  if [ ! -s "out/shots/$1.png" ] || [ "$(stat -c%s "out/shots/$1.png")" -lt 2000 ]; then
    sleep 2
    adb exec-out screencap -p > "out/shots/$1.png" 2>/dev/null
  fi
  if [ ! -s "out/shots/$1.png" ] || [ "$(stat -c%s "out/shots/$1.png")" -lt 2000 ]; then
    sleep 3
    adb exec-out screencap -p > "out/shots/$1.png" 2>/dev/null
  fi
  echo "shot: $1 ($(stat -c%s "out/shots/$1.png" 2>/dev/null || echo 0) bytes)"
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

# the app's own permission sheet, when it appears: press the allow button
clear_dialogs() {
  ui
  for label in '^Allow$' '^Allow all the time$' '^While using the app$' '^OK$' '^Got it$'; do
    tap_text "$label" >/dev/null 2>&1 || true
  done
  sleep 1
}

echo "=== install ==="
if adb install -r -t "$APK" >/dev/null 2>&1; then
  echo "PASS: the APK installed"
else
  echo "FAIL: the APK did not install"
  fail=1
fi
adb shell pm list packages | grep -q "$PKG" && echo "PASS: the package is on the phone" || { echo "FAIL: package missing"; fail=1; }

echo "=== harness pre-grants and a mock position ==="
for p in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS ACTIVITY_RECOGNITION; do
  adb shell pm grant "$PKG" "android.permission.$p" >/dev/null 2>&1
  echo "grant $p: $(adb shell dumpsys package "$PKG" | grep -c "android.permission.$p: granted=true")"
done
adb shell cmd location set-location-enabled true 2>&1 | sed 's/^/location-enabled: /'
adb shell settings put secure location_mode 3 >/dev/null 2>&1
for i in 1 2 3; do
  echo "geo fix: $(adb emu geo fix 77.0266 28.4595 2>&1)"
  sleep 3
done
echo "mock position sent: 28.4595,77.0266 (Gurugram)"
adb shell dumpsys location 2>/dev/null | grep -iE 'last location|gps provider' | head -5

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

echo "=== the bridge: does the app get a real position? ==="
adb shell am force-stop "$PKG"
adb logcat -c
adb shell am start -n "$PKG/.SplashActivity" -e ygprobe both >/dev/null
sleep 20
LOC=$(adb logcat -d -s YugProbe:I | tr -d '\r' | grep -E 'locationNow=|locationGet=' | tr '\n' ' ')
echo "PROBE ${LOC:-no location line in the log}"
case "$LOC" in
  *'"lat"'*) echo "PASS: the app read a real position from the phone" ;;
  *) echo "FAIL: the app returned no position"; fail=1 ;;
esac
shot 10-bridge-location

echo "=== the bridge: does the app post a notification? ==="
adb shell am force-stop "$PKG"
adb logcat -c
adb shell am start -n "$PKG/.SplashActivity" -e ygprobe notify >/dev/null
sleep 9
NOTE=$(adb logcat -d -s YugProbe:I | tr -d '\r' | grep 'notify=' | tail -1)
echo "PROBE ${NOTE:-no notify line in the log}"
case "$NOTE" in
  *'"shown":true'*) echo "PASS: the app posted a notification" ;;
  *) echo "FAIL: the app did not post a notification"; fail=1 ;;
esac
adb shell dumpsys notification --noredact > /tmp/notes.txt 2>/dev/null
echo "notification records naming the package: $(grep -c "$PKG" /tmp/notes.txt)"
grep -E 'android.title=|android.text=' /tmp/notes.txt | head -4
shot 11-bridge-notification
adb shell cmd statusbar expand-notifications >/dev/null 2>&1
sleep 2
shot 12-notification-shade

echo "=== the bridge with notifications turned off: does it say so? ==="
adb shell pm revoke "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1
adb shell am force-stop "$PKG"
adb logcat -c
adb shell am start -n "$PKG/.SplashActivity" -e ygprobe notify >/dev/null
sleep 9
DENY=$(adb logcat -d -s YugProbe:I | tr -d '\r' | grep 'notify=' | tail -1)
echo "PROBE ${DENY:-no notify line in the log}"
case "$DENY" in
  *'"reason":"permission"'*) echo "PASS: with notifications off it reports that instead of pretending" ;;
  *) echo "NOTE: the refusal line was not what was expected" ;;
esac
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1
adb shell cmd statusbar collapse >/dev/null 2>&1

echo "=== the setup walk ==="
adb shell am force-stop "$PKG"
adb shell am start -n "$PKG/.SplashActivity" >/dev/null
sleep 6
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

echo "=== Health: from your phone (Health Connect) ==="
clear_dialogs
# this runs straight after the dashboard check, while the app is unlocked and on the dashboard
ui
grep -oE 'Good (morning|afternoon|evening)|Net Worth|Dashboard|Tools' /tmp/ui.xml | sort -u | sed 's/^/before the health step: /'
tap_text '^Tools$' >/dev/null 2>&1 || true
sleep 3
ui
grep -oE 'Health & Fitness|Vault|YugMind|Calculator' /tmp/ui.xml | sort -u | sed 's/^/tools page: /'
sleep 2
tap_text 'Health & Fitness' >/dev/null 2>&1 || tap_text '^Health' >/dev/null 2>&1 || true
sleep 3
shot 13-health-hub
# the From your phone tile sits below the fold: scroll until it is on screen, then tap it
found=0
for i in 1 2 3 4 5 6 7 8; do
  ui
  if grep -q 'From your phone' /tmp/ui.xml; then found=1; break; fi
  adb shell input swipe 400 1150 400 450 250 >/dev/null 2>&1
  sleep 2
done
echo "From your phone tile on screen: $found"
shot 13b-health-hub-scrolled
tap_text 'From your phone' >/dev/null 2>&1 || true
sleep 4
shot 14-health-phone
ui
if grep -q 'Health Connect' /tmp/ui.xml; then
  echo "PASS: the Health Connect screen opened"
else
  echo "FAIL: the Health Connect screen did not open; see shot 14"
  fail=1
fi
grep -oE 'Android 13|not allowed|Nothing has arrived|Daily steps|Install Health Connect|Open Health Connect' /tmp/ui.xml | sort -u | sed 's/^/state on screen: /'
tap_text 'Open Health Connect' >/dev/null 2>&1 || tap_text 'Install Health Connect' >/dev/null 2>&1 || true
sleep 6
shot 15-health-connect-screen
ui
if grep -qiE 'Health Connect|Allow|permission|Play Store' /tmp/ui.xml; then
  echo "PASS: the button answered with a screen of its own"
else
  echo "FAIL: pressing the button produced no screen; see shot 15"
  fail=1
fi
adb shell dumpsys package com.google.android.apps.healthdata 2>/dev/null | grep -m1 -E 'versionName|Unable' | sed 's/^/health connect package: /'
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
sleep 2

echo "=== every tool page opens inside the APK ==="
open_page() {
  rel="$1"; slug="$2"
  adb shell am force-stop "$PKG"
  adb shell am start -n "$PKG/.SplashActivity" -e ygopen "$rel" >/dev/null
  sleep 7
  shot "21-tool-$slug"
  ui
  if grep -qiE 'ERR_FILE_NOT_FOUND|could not be loaded|Aw, Snap|net::ERR' /tmp/ui.xml; then
    echo "FAIL: $rel did not load inside the APK"
    fail=1
  else
    echo "PASS: $rel loaded inside the APK"
  fi
}
open_page 'vault/index.html' 'vault'
open_page 'site/worktime-pro/index.html' 'worktime'
open_page 'site/yugpdf/index.html' 'yugpdf'
open_page 'finance/app.20261215p.html' 'finance'
open_page 'calendar/index.html' 'calendar'
open_page 'diary/index.html' 'diary'
open_page 'calculator/index.html' 'calculator'
open_page 'contacts/index.html' 'contacts'
open_page 'resume-builder/index.html' 'resume-builder'
adb shell am force-stop "$PKG"
adb shell am start -n "$PKG/.SplashActivity" >/dev/null
sleep 6

echo "=== the fingerprint: enrol one on the emulator if it can be done cheaply ==="
adb shell locksettings set-pin 1234 2>&1 | sed 's/^/locksettings: /'
adb shell am start -a android.settings.FINGERPRINT_ENROLL >/dev/null 2>&1
sleep 4
shot 22-fingerprint-enrol
enrolled=0
for i in $(seq 1 10); do
  adb emu finger touch 1 >/dev/null 2>&1
  sleep 2
  ui
  if grep -qiE 'fingerprint added|added|done|Done' /tmp/ui.xml; then enrolled=1; fi
done
shot 22b-fingerprint-enrol-done
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1
sleep 2
echo "fingerprint enrolled on the emulator: $enrolled"

echo "=== Settings: the fingerprint switch ==="
tap_text '^Settings$' >/dev/null 2>&1 || tap_text '^More$' >/dev/null 2>&1 || true
sleep 3
tap_text 'General' >/dev/null 2>&1 || true
sleep 2
shot 23-settings-general
ui
grep -oE 'Fingerprint|On|Off' /tmp/ui.xml | sort -u | sed 's/^/switch text on screen: /'
tap_text 'Fingerprint' >/dev/null 2>&1 || true
sleep 2
shot 24-fingerprint-switch-on
tap_text '^Save$' >/dev/null 2>&1 || tap_text '^सहेजें$' >/dev/null 2>&1 || true
sleep 3
shot 24b-settings-saved

echo "=== the eye button with the fingerprint on ==="
adb logcat -c
tap_text '^Home$' >/dev/null 2>&1 || tap_text '^Dashboard$' >/dev/null 2>&1 || true
sleep 3
shot 25-dashboard-before-eye
ui
eye=$(python3 - <<'PY'
import re
try:
    data = open('/tmp/ui.xml', encoding='utf-8', errors='replace').read()
except Exception:
    raise SystemExit(0)
best = None
for node in re.finditer(r'<node[^>]*>', data):
    tag = node.group(0)
    text = re.search(r'text="([^"]*)"', tag)
    desc = re.search(r'content-desc="([^"]*)"', tag)
    label = ((text.group(1) if text else '') + ' ' + (desc.group(1) if desc else '')).strip()
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    if not bounds:
        continue
    if '👁' in label or 'eye' in label.lower() or 'show' in label.lower():
        x1, y1, x2, y2 = map(int, bounds.groups())
        print((x1 + x2) // 2, (y1 + y2) // 2)
        break
PY
)
echo "eye button at: ${eye:-not found}"
if [ -n "$eye" ]; then
  adb shell input tap $eye
  sleep 2
  adb emu finger touch 1 >/dev/null 2>&1
  sleep 5
  shot 26-after-eye-tap
  adb emu finger touch 1 >/dev/null 2>&1
  sleep 4
  shot 26b-after-finger-touch
fi
echo "--- the shell's own record of the fingerprint ---"
adb logcat -d -s YugBio:I | tr -d '\r' | tail -8
ui
if grep -qiE 'Enter your password|password' /tmp/ui.xml; then
  echo "NOTE: a password card is on screen after the eye tap"
else
  echo "no password card on screen after the eye tap"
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
  echo "location probe: ${LOC:-none}"
  echo "notify probe: ${NOTE:-none}"
  echo "notify-off probe: ${DENY:-none}"
  echo "version: $(adb shell dumpsys package "$PKG" | grep -oE 'versionName=[0-9.]+' | head -1) $(adb shell dumpsys package "$PKG" | grep -oE 'versionCode=[0-9]+' | head -1)"
  echo "apk bytes: $(stat -c%s "$APK")"
  echo "result: $fail"
} > out/shots/timings.txt
cat out/shots/timings.txt

echo "result: $fail (0 means every required check passed)"
exit $fail
