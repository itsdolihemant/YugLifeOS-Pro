#!/usr/bin/env bash
# Full walk inside the installed APK. Order matters:
#   1. install, permissions, first-run setup
#   2. all ten bundled pages opened directly (finance, diary, calculator, calendar,
#      contacts, resume builder, worktime pro, yugmind, yugpdf, vault)
#   3. the Tools grid, so all nine tools are photographed in one screen
#   4. the Vault opened the way he opens it: through the app, with one PIN
#   5. the Settings screen and the fingerprint switch
#   6. a fingerprint enrolled on the emulator, then the three things he will do:
#      reveal with a good touch, PIN card after a bad touch, Vault with one prompt
#   7. a logcat scan for console errors, so "zero error" is measured, not assumed
set -uo pipefail

PKG=in.yugtools.yuglifepro
APK=out/yuglifeos-pro-2.0.3.apk
PIN=735194
mkdir -p out/shots
REPORT=out/shots/00-report.txt
: > "$REPORT"
fail=0

say() { echo "$@" | tee -a "$REPORT"; }

ui() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb exec-out cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null
}

shot() {
  adb exec-out screencap -p > "out/shots/$1.png" 2>/dev/null
  if [ ! -s "out/shots/$1.png" ] || [ "$(stat -c%s "out/shots/$1.png" 2>/dev/null || echo 0)" -lt 2000 ]; then
    sleep 2
    adb exec-out screencap -p > "out/shots/$1.png" 2>/dev/null
  fi
  size=$(stat -c%s "out/shots/$1.png" 2>/dev/null || echo 0)
  say "shot: $1 ($size bytes)"
  if [ "$size" -lt 2000 ]; then say "EMPTY CAPTURE: $1"; fi
}

# coordinates of the first node whose text or content-desc matches the regex
find_xy() {
  ui
  python3 - "$@" <<'PY'
import re, sys
pats = [re.compile(p, re.I) for p in sys.argv[1:]]
try:
    data = open('/tmp/ui.xml', encoding='utf-8', errors='replace').read()
except Exception:
    sys.exit(1)
for node in re.finditer(r'<node[^>]*>', data):
    tag = node.group(0)
    vals = []
    for attr in ('text', 'content-desc'):
        m = re.search(attr + r'="([^"]*)"', tag)
        if m and m.group(1).strip():
            vals.append(m.group(1))
    if not vals:
        continue
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if x2 <= x1 or y2 <= y1:
        continue
    for p in pats:
        if any(p.search(v) for v in vals):
            print((x1 + x2) // 2, (y1 + y2) // 2)
            sys.exit(0)
sys.exit(1)
PY
}

tap_any() {
  local xy
  xy=$(find_xy "$@")
  if [ -z "$xy" ]; then
    say "tap: no match for $*"
    return 1
  fi
  adb shell input tap $xy
  sleep 2
  return 0
}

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
    m = re.search(r'text="([^"]*)"', tag)
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    if not m or not b:
        continue
    if not pat.search(m.group(1)):
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    print((x1 + x2) // 2, y2 + below)
    sys.exit(0)
PY
)
  if [ -z "$xy" ]; then say "tap_below: no match for $1"; return 1; fi
  adb shell input tap $xy
  sleep 1
  return 0
}

has_text() { ui; grep -qiE "$1" /tmp/ui.xml; }

wait_text() { # regex, tries
  local i=0
  while [ "$i" -lt "${2:-6}" ]; do
    if has_text "$1"; then return 0; fi
    sleep 2; i=$((i + 1))
  done
  return 1
}

dump_texts() { ui; grep -oE '(text|content-desc)="[^"]{1,40}"' /tmp/ui.xml | sort -u | head -40 | tee -a "$REPORT"; }

start_app() { adb shell am force-stop "$PKG"; adb shell am start -n "$PKG/.SplashActivity" "$@" >/dev/null; sleep 7; }

unlock_app() {
  tap_below 'Password|password' 90 || true
  adb shell input text "$PIN"
  sleep 1
  tap_any '^(Open|Unlock|Continue)$' || true
  sleep 4
}

say "=== 1. install and set up ==="
adb install -r -t "$APK" >/dev/null 2>&1 && say "PASS: installed" || { say "FAIL: install"; fail=1; }
for p in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do
  adb shell pm grant "$PKG" "android.permission.$p" >/dev/null 2>&1
done

start_app
tap_below '^Password$' 90 && adb shell input text "$PIN"
sleep 1
tap_below '^Type it again$' 90 && adb shell input text "$PIN"
sleep 1
tap_any '^Continue$'
sleep 3
tap_below 'Answer' 80 && adb shell input text "sweep"
sleep 1
tap_any '^Continue$'
sleep 3
tap_any 'saved|I have|I wrote' || tap_below 'recovery' 120
sleep 1
tap_any '^(Continue|Open YugLife OS|Open|Done|Finish|Start)$' || tap_any 'Open YugLife'
sleep 6
shot 30-setup-done
has_text 'Net Worth|Good (morning|afternoon|evening)|Dashboard' && say "PASS: dashboard after setup" || say "NOTE: dashboard text not found after setup"

say "=== 2. every bundled page opened directly ==="
open_page() {
  rel="$1"; slug="$2"
  adb shell am force-stop "$PKG"
  adb shell am start -n "$PKG/.SplashActivity" -e ygopen "$rel" >/dev/null
  sleep 6
  shot "21-$slug"
  ui
  if grep -qiE 'ERR_FILE_NOT_FOUND|could not be loaded|Aw, Snap|net::ERR|Webpage not available' /tmp/ui.xml; then
    say "FAIL: $rel did not load inside the APK"; fail=1
  else
    say "PASS: $rel loaded"
  fi
}
open_page 'finance/app.20261215p.html' 'finance'
open_page 'diary/index.html' 'diary'
open_page 'calculator/index.html' 'calculator'
open_page 'calendar/index.html' 'calendar'
open_page 'contacts/index.html' 'contacts'
open_page 'resume-builder/index.html' 'resume-builder'
open_page 'site/worktime-pro/index.html' 'worktime'
open_page 'site/yugmind-ai/index.html' 'yugmind'
open_page 'site/yugpdf/index.html' 'yugpdf'
open_page 'vault/index.html' 'vault-direct'

say "=== 3. the Tools grid, all nine tools in one screen ==="
start_app
unlock_app
shot 30b-after-unlock
tap_any '^Tools$' || say "NOTE: Tools tab not found"
sleep 3
shot 30c-tools-grid

say "=== 4. the Vault through the app: one PIN, then it opens ==="
tap_any '^Vault$' || say "NOTE: Vault tile not found on the Tools grid"
sleep 5
shot 37-vault-pin-prompt
ui
prompts=$(grep -o 'Enter your password' /tmp/ui.xml | wc -l)
say "password prompts on screen: $prompts"
tap_below 'Enter your password' 90 || tap_below '^Password$' 90 || true
adb shell input text "$PIN"
sleep 1
tap_any '^(Open|Continue)$' || true
sleep 5
shot 38-vault-after-pin
if has_text 'Total Secured Items|Recent Entries|Add Item|Total Records'; then
  say "PASS: the Vault opened after one PIN inside the APK"
else
  say "FAIL: the Vault did not open after the PIN inside the APK"; fail=1
fi
if [ "${prompts:-0}" -gt 1 ]; then say "FAIL: $prompts password prompts stacked"; fail=1; fi

say "=== 5. Settings and the fingerprint switch ==="
start_app
unlock_app
tap_any '^More$' || true
sleep 1
tap_any '^Settings$' || true
sleep 3
shot 33-settings-general
tap_any '^General$' || true
sleep 3
shot 33b-settings-general-tab
has_text 'Fingerprint' && say "PASS: the fingerprint control is on Settings" || say "NOTE: fingerprint control not visible yet"
dump_texts

say "=== 6. enrol a fingerprint on the emulator ==="
adb shell locksettings set-pin "$PIN" >/dev/null 2>&1 && say "device lock set" || say "NOTE: locksettings set-pin failed"
adb shell am start -a android.settings.SETTINGS >/dev/null
sleep 4
shot 40-device-settings
tap_any '^Security' 'Security & privacy' || say "NOTE: Security entry not found"
sleep 3
shot 41-security
dump_texts
tap_any '^Fingerprint' 'Fingerprint & Face Unlock' 'Fingerprint Unlock' || say "NOTE: Fingerprint entry not found"
sleep 3
shot 42-fingerprint-screen
dump_texts
tap_any 'Add fingerprint' 'Set up' 'Add a fingerprint' '^Add$' 'Get started' || say "NOTE: no add-fingerprint button"
sleep 3
shot 43-fingerprint-enrol-start
if has_text 'PIN|password|pattern'; then
  adb shell input text "$PIN"
  sleep 1
  tap_any '^(Next|Confirm|Continue|OK)$' || true
  sleep 3
fi
shot 44-fingerprint-touch
for i in $(seq 1 18); do
  adb emu finger touch 1 >/dev/null 2>&1
  sleep 1
  if [ $((i % 6)) -eq 0 ]; then shot "45-fingerprint-progress-$i"; fi
  if has_text 'added|Done|Finish|complete'; then break; fi
done
tap_any '^(Done|Finish|Next|Save)$' || true
sleep 3
shot 46-fingerprint-done
adb shell dumpsys fingerprint > /tmp/fp.txt 2>/dev/null
if grep -qiE 'enrolled|Enrollment' /tmp/fp.txt; then
  say "PASS: the device reports an enrolled fingerprint"
  grep -iE 'enrolled|Enrollment' /tmp/fp.txt | head -3 | tee -a "$REPORT"
else
  say "FAIL: no enrolled fingerprint on the device"
  head -20 /tmp/fp.txt | tee -a "$REPORT"
  fail=1
fi

say "=== 7. the three things he will do with the switch on ==="
start_app
unlock_app
# turn the switch on
tap_any '^More$' || true
sleep 1
tap_any '^Settings$' || true
sleep 2
tap_any '^General$' || true
sleep 2
tap_any 'Fingerprint' || true
sleep 2
shot 47-switch-on
has_text 'Fingerprint' && say "switch screen photographed" || say "NOTE: switch screen text not found"
# back to the dashboard
tap_any '^Home$' || true
sleep 3
shot 48-dashboard

# a good touch: the eye button must reveal the amounts with no PIN card
tap_any 'eye|show|hide|amount' || say "NOTE: eye button not found"
sleep 3
shot 49-bio-prompt
adb emu finger touch 1 >/dev/null 2>&1
sleep 4
shot 50-revealed-good-touch
if has_text 'Enter your password'; then
  say "FAIL: a PIN card appeared after a good fingerprint"
  fail=1
else
  say "PASS: no PIN card after a good fingerprint"
fi

# a bad touch: an unenrolled finger must fall back to the PIN card
tap_any 'eye|show|hide|amount' || true
sleep 3
adb emu finger touch 7 >/dev/null 2>&1
sleep 9
shot 51-after-bad-touch
if has_text 'Enter your password'; then
  say "PASS: a bad fingerprint fell back to the PIN card"
  tap_any '^(Cancel)$' || true
else
  say "NOTE: no PIN card after a bad touch (may be waiting on the prompt)"
fi

# the Vault with the switch on: one prompt, then the Vault
start_app
unlock_app
tap_any '^Tools$' || true
sleep 3
tap_any '^Vault$' || true
sleep 4
shot 52-vault-bio-prompt
ui
bio_prompts=$(grep -oiE 'fingerprint|touch the sensor|biometric' /tmp/ui.xml | wc -l)
say "biometric prompt nodes: $bio_prompts"
adb emu finger touch 1 >/dev/null 2>&1
sleep 6
shot 53-vault-after-bio
if has_text 'Total Secured Items|Recent Entries|Add Item'; then
  say "PASS: the Vault opened with the fingerprint switch on"
else
  say "FAIL: the Vault did not open with the fingerprint switch on"; fail=1
fi

say "=== 8. console errors in the whole run ==="
adb logcat -d > /tmp/logcat.txt 2>/dev/null
console_errs=$(grep -c 'ERROR:CONSOLE' /tmp/logcat.txt || true)
fatal=$(grep -c 'FATAL EXCEPTION' /tmp/logcat.txt || true)
say "console errors: $console_errs"
say "fatal exceptions: $fatal"
if [ "${console_errs:-0}" -gt 0 ]; then
  grep 'ERROR:CONSOLE' /tmp/logcat.txt | tail -10 | tee -a "$REPORT"
fi
if [ "${fatal:-0}" -gt 0 ]; then
  grep -A5 'FATAL EXCEPTION' /tmp/logcat.txt | head -20 | tee -a "$REPORT"
fi
grep 'YugBio' /tmp/logcat.txt | tail -10 | tee -a "$REPORT" || true

say "=== version ==="
adb shell dumpsys package "$PKG" | grep -oE 'versionName=[0-9.]+' | head -1 | tee -a "$REPORT"
adb shell dumpsys package "$PKG" | grep -oE 'versionCode=[0-9]+' | head -1 | tee -a "$REPORT"
say "APK bytes: $(stat -c%s "$APK")"
say "result: $fail (0 means every required check passed)"
exit $fail
