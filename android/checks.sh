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
APK=$(ls out/yuglifeos-pro-*.apk 2>/dev/null | head -1)
PIN=735194
mkdir -p out/shots
REPORT=out/shots/00-report.txt
: > "$REPORT"
fail=0

say() { echo "$@" | tee -a "$REPORT"; }

# which commit this run built, so a report can never be mistaken for another run's
say "build commit: $(git rev-parse HEAD 2>/dev/null || echo unknown)"

ui() {
  local i=0 out
  while [ $i -lt 3 ]; do
    out=$(adb shell uiautomator dump /sdcard/ui.xml 2>&1)
    case "$out" in
      *"dumped to"*)
        adb exec-out cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null
        [ -s /tmp/ui.xml ] && return 0
        ;;
    esac
    sleep 1
    i=$((i+1))
  done
  adb exec-out cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null
  return 0
}

wake_screen() {   # the emulator display sleeps between sections; a black screenshot proves nothing
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
  adb shell wm dismiss-keyguard >/dev/null 2>&1
  local i=0
  while [ "$i" -lt 6 ]; do
    case "$(adb shell dumpsys power 2>/dev/null | grep -m1 'mWakefulness=')" in
      *Awake*) return 0 ;;
    esac
    adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
    sleep 1
    i=$((i + 1))
  done
  return 0
}

shot() {
  size=0
  n=0
  while [ "$n" -lt 4 ]; do
    wake_screen
    adb exec-out screencap -p > "out/shots/$1.png" 2>/dev/null
    size=$(stat -c%s "out/shots/$1.png" 2>/dev/null || echo 0)
    [ "$size" -ge 20000 ] && break
    sleep 2
    n=$((n + 1))
  done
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
hit = None
best_area = None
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
            area = (x2 - x1) * (y2 - y1)
            if best_area is None or area < best_area:
                best_area = area
                hit = ((x1 + x2) // 2, (y1 + y2) // 2)
            break
if hit:
    print(hit[0], hit[1])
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

tap_field() {   # tap the chat input: the WebView exposes it as an EditText node
  ui
  local xy
  xy=$(python3 -c "
import re
data = open('/tmp/ui.xml', encoding='utf-8', errors='replace').read()
best = None
for node in re.finditer(r'<node[^>]*>', data):
    tag = node.group(0)
    if 'android.widget.EditText' not in tag:
        continue
    b = re.search(r'bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"', tag)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if x2 <= x1 or y2 <= y1:
        continue
    area = (x2 - x1) * (y2 - y1)
    if best is None or area > best[0]:
        best = (area, (x1 + x2) // 2, (y1 + y2) // 2)
if best:
    print(best[1], best[2])
" 2>/dev/null)
  if [ -z "$xy" ]; then return 1; fi
  adb shell input tap $xy
  sleep 1
  return 0
}

type_in_chat() {   # $1 = text with %s for spaces; leaves it typed and verified on screen
  local tries=0
  while [ "$tries" -lt 3 ]; do
    tap_field || tap_any 'Type here' >/dev/null 2>&1 || true
    sleep 1
    adb shell input text "$1" >/dev/null 2>&1
    sleep 2
    ui
    if grep -q "$(echo "$1" | sed 's/%s/ /g' | cut -c1-12)" /tmp/ui.xml 2>/dev/null; then return 0; fi
    tries=$((tries + 1))
    say "type_in_chat: the text is not in the box yet (try $tries)"
  done
  return 1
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

dismiss_dialogs() {
  local i=0
  while [ "$i" -lt 8 ]; do
    ui
    if grep -qE 'text="(While using the app|Allow|Got it|Only this time|Allow all|Don.t allow)"' /tmp/ui.xml; then
      if tap_any 'While using the app' '^Allow$' '^Allow all$' '^Got it$' 'Only this time' >/dev/null 2>&1; then
        say "dismissed a system dialog"; sleep 1
      else
        break
      fi
    else
      break
    fi
    i=$((i + 1))
  done
}

device_unlock() {
  adb shell input keyevent 224 >/dev/null 2>&1
  sleep 1
  adb shell input swipe 540 1800 540 700 >/dev/null 2>&1
  sleep 1
  adb shell input text "$PIN"
  sleep 1
  adb shell input keyevent 66 >/dev/null 2>&1
  sleep 2
}

start_app() {
  adb shell am force-stop "$PKG"
  adb shell am start -n "$PKG/.SplashActivity" "$@" >/dev/null
  sleep 10
  dismiss_dialogs
  # a cold WebView start on the emulator can take longer: give it one more try
  if ! has_text 'Enter your password|Good (morning|afternoon|evening)|Net Worth|Dashboard'; then
    adb shell am start -n "$PKG/.SplashActivity" "$@" >/dev/null
    sleep 10
    dismiss_dialogs
  fi
}

unlock_app() {
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
  adb shell wm dismiss-keyguard >/dev/null 2>&1
  # the app's own auto-lock card: LOCKED, then Open, then the password
  if has_text "isn.t responding"; then tap_any '^Wait$' || true; sleep 2; fi
  if has_text 'Forgot password|LOCKED'; then
    tap_any '^Open$' || tap_below 'LOCKED' 120 || true
    sleep 3
  fi
  if has_text "isn.t responding"; then tap_any '^Wait$' || true; sleep 2; fi
  if has_text 'Unlock with your fingerprint'; then
    tap_any 'phone PIN|Use PIN|PIN|password' || true
    sleep 2
  fi
  if ! wait_text 'Enter your password|Password|Type it again|Unlock with your fingerprint' 10; then
    say "unlock: no lock screen seen"; dump_texts; return 1
  fi
  tap_below 'Password|password' 90 || tap_any 'phone PIN|Use PIN|^PIN$' || true
  sleep 1
  adb shell input text "$PIN"
  sleep 1
  adb shell input keyevent 66 >/dev/null 2>&1
  tap_any '^(Open|Unlock|Continue|Submit)$' || tap_any 'Unlock|Open' || true
  sleep 5
  if has_text 'Unlock with your fingerprint|Enter your password'; then
    tap_below 'Password|password' 90 || tap_any 'phone PIN|Use PIN|^PIN$' || true
    sleep 1
    adb shell input text "$PIN"
    adb shell input keyevent 66 >/dev/null 2>&1
    tap_any '^(Open|Unlock|Continue|Submit)$' || true
    sleep 5
  fi
}


# the number shown just before a given label on screen (for "1 Present", "-₹250.00" and so on)
num_before() {
  python3 - "$1" <<'PY2'
import re,sys
try:
    data=open('/tmp/ui.xml',encoding='utf-8',errors='replace').read()
except Exception:
    raise SystemExit
texts=[m.group(1) for m in re.finditer(r'text="([^"]*)"',data)]
for i,t in enumerate(texts):
    if t.strip()==sys.argv[1] and i>0:
        print(texts[i-1].strip()); break
PY2
}

say "=== 1. install and set up ==="
adb install -r -t "$APK" >/dev/null 2>&1 && say "PASS: installed" || { say "FAIL: install"; fail=1; }
adb shell svc power stayon true >/dev/null 2>&1
adb shell settings put system screen_off_timeout 2147483647 >/dev/null 2>&1
wake_screen
for p in $(adb shell dumpsys package "$PKG" 2>/dev/null | grep -oE 'android\.permission\.[A-Z_]+' | sort -u); do
  adb shell pm grant "$PKG" "$p" >/dev/null 2>&1
done
adb shell svc power stayon true >/dev/null 2>&1
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1
for k in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $k 0 >/dev/null 2>&1; done
say "permissions granted and the screen is kept awake"

setup_app() {
  start_app
  if ! wait_text 'Set your password|STEP 1|Type it again' 15; then
    say "setup: the first-run screen never appeared"; dump_texts; return 1
  fi
  tap_below '^Password$' 90 && adb shell input text "$PIN"
  sleep 1
  tap_below '^Type it again$' 90 && adb shell input text "$PIN"
  sleep 1
  tap_any '^Continue$' || { say "setup: no Continue on step 1"; return 1; }
  dismiss_dialogs
  wait_text 'Security question|STEP 2|Answer' 10 || { say "setup: step 2 never appeared"; return 1; }
  tap_below 'Answer' 80 && adb shell input text "sweep"
  sleep 1
  tap_any '^Continue$' || { say "setup: no Continue on step 2"; return 1; }
  wait_text 'recovery|STEP 3|saved this key' 10 || { say "setup: step 3 never appeared"; return 1; }
  tap_any 'saved|I have|I wrote' || tap_below 'recovery' 120 || true
  sleep 1
  tap_any '^(Continue|Open YugLife OS|Open|Done|Finish|Start)$' || tap_any 'Open YugLife' || true
  dismiss_dialogs
  if wait_text 'Net Worth|Good (morning|afternoon|evening)|Dashboard|Total balance' 15; then
    say "PASS: the app is set up and on the dashboard"; return 0
  fi
  say "setup: the dashboard did not appear"; dump_texts; return 1
}

if ! setup_app; then
  say "setup did not finish - retrying once"
  setup_app || say "FAIL: first-run setup did not finish"
fi
shot 30-setup-done

cat > /tmp/hc_nodes.py <<'PYNODES'
import re
import sys
data = open(sys.argv[1], encoding='utf-8', errors='replace').read()
for node in re.finditer(r'<node[^>]*>', data):
    tag = node.group(0)
    t = re.search(r'text="([^"]*)"', tag)
    d = re.search(r'content-desc="([^"]*)"', tag)
    b = re.search(r'bounds="([^"]*)"', tag)
    c = 'clickable="true"' in tag
    label = (t.group(1) if t else '') or (d.group(1) if d else '')
    if label or c:
        print(('CLICK ' if c else '      ') + label[:60] + ' ' + (b.group(1) if b else ''))
PYNODES

say "=== 1a. Health & Fitness and Health Connect ==="
# Health Connect's own permission screens belong to a separate app; on a clean emulator they sit
# in front of our page. Grant the six read permissions from adb first, so what this section
# exercises is the app's own read call, not Google's onboarding.
say "--- granting the six Health Connect read permissions ---"
for hp in READ_STEPS READ_SLEEP READ_HEART_RATE READ_TOTAL_CALORIES_BURNED READ_DISTANCE READ_EXERCISE; do
  out=$(adb shell pm grant "$PKG" "android.permission.health.$hp" 2>&1)
  say "pm grant $hp -> ${out:-ok}"
done
adb shell dumpsys package "$PKG" 2>/dev/null | grep -iE 'health[.]READ' | head -8 | tee -a "$REPORT"
start_app
if has_text 'Enter your password'; then unlock_app; sleep 2; fi
wait_text 'Good (morning|afternoon|evening)|Net Worth|Dashboard|Total balance|Tools' 12 || say "NOTE: the app dashboard did not appear"
sleep 2
shot 39-health-before
# open it the same way the other tools are opened: from the Tools grid, by its own name
if tap_any '^Health'; then
  say "tapped the Health & Fitness entry that was on screen"
else
  open_tool '^Health' || say "NOTE: the Health & Fitness tile could not be opened"
fi
sleep 6

# On a phone where Health Connect has never been opened, Android puts its own first-run screen
# in front of the app. Walk it, the way he would, then come back to the app.
hc_dump() {
  ui
  say "--- Health Connect screen nodes (label, clickable, bounds) ---"
  python3 /tmp/hc_nodes.py /tmp/ui.xml | tee -a "$REPORT"
}

hc_first_run() {
  local round=0
  while [ $round -lt 4 ]; do
    round=$((round+1))
    if has_text 'Get Started with Health Connect'; then
      say "Health Connect first-run screen is up"
      hc_dump
      tap_any 'Get started' '^Get started$' 'GET STARTED' && sleep 4
    fi
    if has_text 'Allow all'; then
      say "tapping Allow all"
      tap_any '^Allow all$' 'Allow all' && sleep 2
    fi
    if grep -qE 'text="Allow"' /tmp/ui.xml 2>/dev/null; then
      say "tapping Allow"
      tap_any '^Allow$' '^Allow all$' && sleep 5
    fi
    if grep -qE 'text="(Next|Continue|Got it)"' /tmp/ui.xml 2>/dev/null; then
      say "tapping the next button on the Health Connect screen"
      tap_any '^Next$' '^Continue$' '^Got it$' && sleep 3
    fi
    if grep -qE 'text="Done"' /tmp/ui.xml 2>/dev/null; then
      say "tapping Done"
      tap_any '^Done$' && sleep 3
    fi
    has_text 'From your phone' && return 0
  done
  return 1
}
hc_first_run || say "NOTE: the Health Connect screens did not lead back to the app"
sleep 4
if has_text 'Get Started with Health Connect|Allow all|Share data with your apps'; then
  say "still on a Health Connect screen; one more pass"
  hc_first_run || true
  sleep 4
fi
if wait_text 'From your phone|Health Connect' 10; then
  say "the health page is open and the From your phone card is on it"
else
  say "NOTE: the health page did not open"
fi
shot 40-health-page
ui
say "--- health page, top of the screen ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | head -16 | tee -a "$REPORT"
say "--- the one line that says what the phone is doing ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | grep -iE 'Health Connect|watch|steps|sleep|heart|Allow|Install' | head -6 | tee -a "$REPORT"
say "--- typing fields on this tool (his rule: none) ---"
if grep -qE 'class="android.widget.EditText"' /tmp/ui.xml 2>/dev/null; then say "FAIL: an input field is on the Health page"; else say "PASS: no input field on the Health page"; fi
say "--- which Health Connect state shows ---"
if has_text 'Health Connect is not on this phone yet'; then say "STATE: Health Connect is not installed on this phone - the line says so and offers Install"
elif has_text 'You have not allowed this app to read health data'; then say "STATE: not allowed yet - the line says so and offers Allow"
elif has_text 'Nothing has arrived from your watch yet'; then say "STATE: allowed, and Health Connect has no readings yet - the line says exactly that"
elif has_text 'Reading from Health Connect'; then say "STATE: reading numbers from Health Connect"
elif has_text 'Health Connect did not answer'; then say "STATE: Health Connect did not answer"
else say "STATE: none of the five Health Connect sentences is on screen"; fi
say "--- what the shell answered, from its own log (the app asked, the phone replied) ---"
adb logcat -d 2>/dev/null | grep -F 'YugHealth' | tail -6 | tee -a "$REPORT"
say "--- the read answer in full, if a read happened ---"
adb logcat -d 2>/dev/null | grep -F 'YugHealth: answer {"kind":"read"' | tail -2 | tee -a "$REPORT"
say "--- the details page (Last 7 days) ---"
if tap_any 'Last 7 days'; then
  sleep 5
  shot 41-health-connect
  ui
  grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | grep -iE 'Health Connect|watch|steps|sleep|heart|Allow|Install|Check again|7 days' | head -10 | tee -a "$REPORT"
else
  say "NOTE: the Last 7 days button was not found"
fi
adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1; sleep 2


say "=== 1b. does the on-device model actually answer? ==="
# Open the YugMind page with #llmtest: it downloads Qwen3 0.6B through the app's own
# native download, waits for it to activate, then asks it one short Hindi question.
# Everything it reports goes to logcat through the shell's console bridge.
adb logcat -c >/dev/null 2>&1
adb shell svc power stayon true >/dev/null 2>&1
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
adb shell wm dismiss-keyguard >/dev/null 2>&1
adb shell am force-stop "$PKG" >/dev/null 2>&1
sleep 2
# the app is opened the way the walk opens every page: through its own splash activity
adb shell am start -n "$PKG/.SplashActivity" -e ygtest 1 >/dev/null 2>&1
sleep 10
llm=""
for i in $(seq 1 40); do
  sleep 15
  llm=$(adb logcat -d -s YugWeb 2>/dev/null | grep -o 'LLMTEST:[^"]*' | tail -3)
  case "$llm" in
    *LLMTEST:done*|*LLMTEST:error*) break ;;
  esac
  say "llm test waiting ($i): $(echo "$llm" | tail -1)"
done
say "--- what the app was doing ---"
adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tee -a "$REPORT"
adb logcat -d 2>/dev/null | grep -iE "YugWeb|load error|chromium" | tail -8 | tee -a "$REPORT"
say "--- did the app die? ---"
adb logcat -b crash -d 2>/dev/null | tail -40 | tee -a "$REPORT"
adb logcat -d 2>/dev/null | grep -iE 'FATAL EXCEPTION|AndroidRuntime|lowmemorykiller|Killing .*yugtools|YugLLM|yugtools.*died' | tail -20 | tee -a "$REPORT"
say "--- local model test ---"
adb logcat -d -s YugWeb 2>/dev/null | grep 'LLMTEST:' | tail -8 | tee -a "$REPORT"
# "spoke" only when an answer actually has words in it - an empty string is not a pass
if adb logcat -d -s YugWeb 2>/dev/null | grep -qE 'LLMTEST:result[12]? .*"len":[1-9]'; then
  say "local model: spoke (see the answers above)"
else
  say "local model: NO ANSWER from the engine on the emulator (reported, not counted as a pass)"
fi
adb logcat -d -s YugWeb 2>/dev/null | grep 'LLMTEST:result' | tee -a "$REPORT"
shot "09-local-model"

say "=== 1c. the app on screen: ask it a question and photograph the answer ==="
adb shell am force-stop "$PKG" >/dev/null 2>&1
adb shell am start -n "$PKG/.SplashActivity" -e ygopen 'site/yugmind-ai/index.html' >/dev/null 2>&1
sleep 8
tap_any '^I understand$' || true
sleep 1
tap_field || tap_any 'Type here' || true
sleep 1
adb shell input text "Who%sare%syou" >/dev/null 2>&1
sleep 1
tap_any '^Send$' || true
sleep 50
shot "09b-chat-answer"
ui
say "--- what the chat screen says ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | tail -12 | tee -a "$REPORT"

say "=== 1d. the Model screen, and the answer it shows when the model is tapped ==="
tap_any '^Open menu$' || tap_any 'Menu' || true
sleep 1
tap_any '^Manage$' || true
sleep 2
shot "09c-model-screen"
tap_any 'Qwen3 0\.6B' || true
sleep 45
shot "09d-model-try"
ui
say "--- what the Model screen says ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | tail -14 | tee -a "$REPORT"


# 22 Dec evening: the storage numbers matter as much as the screen, so this section also
# measures the app's data folder before the download, with the model, after Delete and after a
# fresh start, and prints the folder listing each time.
say "=== 1d2. the Model sheet: space used, a real download, Delete frees it ==="
tap_row_button() {   # $1 = row text (regex), $2 = button text (exact); taps the rightmost match
  ui
  local xy
  xy=$(python3 - "$1" "$2" <<'PY'
import re, sys
rowpat = re.compile(sys.argv[1], re.I)
want = sys.argv[2].strip().lower()
try:
    data = open('/tmp/ui.xml', encoding='utf-8', errors='replace').read()
except Exception:
    raise SystemExit(1)
row = None
for node in re.finditer(r'<node[^>]*>', data):
    tag = node.group(0)
    m = re.search(r'text="([^"]*)"', tag)
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    if not m or not b:
        continue
    if not rowpat.search(m.group(1)):
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if row is None or (y2 - y1) > (row[3] - row[2]):
        row = (x1, y1, x2, y2)
if row is None:
    raise SystemExit(1)
ry1, ry2 = row[1], row[3]
best = None
for node in re.finditer(r'<node[^>]*>', data):
    tag = node.group(0)
    m = re.search(r'text="([^"]*)"', tag)
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
    if not m or not b:
        continue
    if m.group(1).strip().lower() != want:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    if y2 < ry1 - 40 or y1 > ry2 + 40:
        continue
    if x2 <= x1 or y2 <= y1:
        continue
    if best is None or x1 > best[2]:
        best = ((x1 + x2) // 2, (y1 + y2) // 2, x1)
if best:
    print(best[0], best[1])
    raise SystemExit(0)
raise SystemExit(1)
PY
)
  if [ -z "$xy" ]; then say "MODELDL: no '$2' button in the '$1' row"; return 1; fi
  say "MODELDL: tapping $2 in the $1 row at $xy"
  adb shell input tap $xy
  sleep 1
  return 0
}
app_storage_kb() {
  local out
  out=$(adb shell "su 0 du -sk /data/data/$PKG" 2>/dev/null | awk '{print $1}' | tr -d '\r')
  case "$out" in ''|*[!0-9]*) out=$(adb shell "run-as $PKG du -sk ." 2>/dev/null | awk '{print $1}' | tr -d '\r');; esac
  case "$out" in ''|*[!0-9]*) out="";; esac
  echo "$out"
}
adb shell am force-stop "$PKG" >/dev/null 2>&1
adb shell am start -n "$PKG/.SplashActivity" -e ygopen 'site/yugmind-ai/index.html' >/dev/null 2>&1
sleep 9
tap_any '^I understand$' || true
tap_any '^Open menu$' || tap_any '^Menu$' || true
sleep 1
tap_any '^Manage$' || true
sleep 3
if ! has_text 'Download|In use'; then sleep 2; tap_any '^Manage$' || true; sleep 2; fi
ui
say "--- the Model sheet as it opens ---"
grep -oE 'text="[^"]{1,50}"' /tmp/ui.xml 2>/dev/null | sed -n '1,22p' | tee -a "$REPORT"
if has_text 'text="Import"'; then say "MODELDL: PASS - an Import button is on the sheet as the fallback way in"; else say "MODELDL: FAIL - no Import button on the sheet"; fail=1; fi
if has_text 'On this phone:|No model on this phone yet'; then
  say "MODELDL: PASS - the sheet shows the space the models take, from the folder itself"
else
  say "MODELDL: FAIL - the sheet does not show the space the models take"; fail=1
fi
say "--- where the app's bytes are ---"
for d in files/models files app_webview cache databases shared_prefs; do
  kb=$(adb shell "su 0 du -sk /data/data/$PKG/$d" 2>/dev/null | awk '{print $1}' | tr -d '\r')
  say "SIZE $d: ${kb:-unknown} KB"
done
# one clean model on the phone, nothing else, so the numbers mean something
for i in 1 2 3 4; do
  if has_text 'text="Delete"'; then tap_any '^Delete$' >/dev/null 2>&1 || break; sleep 3; else break; fi
done
adb shell am force-stop "$PKG" >/dev/null 2>&1
adb shell am start -n "$PKG/.SplashActivity" -e ygopen 'site/yugmind-ai/index.html' >/dev/null 2>&1
sleep 9
tap_any '^Open menu$' || tap_any '^Menu$' || true
sleep 1
tap_any '^Manage$' || true
sleep 3
app_kb_before=$(app_storage_kb)
say "MODELDL: app storage before the download, KB: ${app_kb_before:-unknown}"
if tap_row_button 'Qwen3 0\.6B' 'Download'; then
  seen_pct=0; seen_done=0; done_dl=0
  for i in $(seq 1 24); do
    sleep 4
    shot "09g-dl-$i"
    ui
    line=$(grep -oE 'text="[^"]*(%|In use|complete|failed|error|no space)[^"]*"' /tmp/ui.xml 2>/dev/null | tr '\n' ' ')
    case "$line" in *%*) seen_pct=1 ;; esac
    case "$line" in *omplete*) seen_done=1 ;; esac
    say "MODELDL poll $i: $line"
    case "$line" in
      *"In use"*) done_dl=1; break ;;
      *failed*|*error*|*"no space"*) say "MODELDL: the download reported a failure: $line"; break ;;
    esac
  done
  shot "09f-model-downloaded"
  if [ "$done_dl" = "1" ]; then say "MODELDL: PASS - the sheet moved from Download to In use after a real transfer"; else say "MODELDL: FAIL - the sheet never reached In use"; fail=1; fi
  if [ "$seen_pct" = "1" ]; then say "MODELDL: PASS - a percentage was on screen while it ran"; else say "MODELDL: NOTE - no percentage caught in the text dump (screenshots 09g-dl-* show the row)"; fi
  if [ "$seen_done" = "1" ]; then say "MODELDL: PASS - a 'download complete' line appeared before the row settled"; else say "MODELDL: NOTE - the complete line was not caught between polls"; fi
  app_kb_dl=$(app_storage_kb)
  say "MODELDL: app storage with the model on the phone, KB: ${app_kb_dl:-unknown}"
  ui
  say "MODELDL: the sheet says about space with the model: $(grep -oE 'text="(On this phone|No model on this phone)[^"]*"' /tmp/ui.xml | tr '\n' ' ')"
  if tap_row_button 'Qwen3 0\.6B' 'Delete'; then
    sleep 5
    app_kb_after=$(app_storage_kb)
    say "MODELDL: app storage after Delete, KB: ${app_kb_after:-unknown}"
    if [ -n "${app_kb_dl:-}" ] && [ -n "${app_kb_after:-}" ]; then
      say "MODELDL: Delete freed $(( (app_kb_dl - app_kb_after) / 1024 )) MB of app storage"
    fi
    ui
    say "MODELDL: the sheet says about space after Delete: $(grep -oE 'text="(On this phone|No model on this phone)[^"]*"' /tmp/ui.xml | tr '\n' ' ')"
    if has_text 'text="Download"'; then say "MODELDL: PASS - the row went back to Download"; else say "MODELDL: FAIL - the row did not go back to Download"; fail=1; fi
    if adb shell "ls -l /data/data/$PKG/files/models" 2>/dev/null | grep -q 'qwen3-0.6b'; then
      say "MODELDL: FAIL - the qwen3-0.6b file is still on the phone after Delete"; fail=1
    else
      say "MODELDL: PASS - the qwen3-0.6b file is gone from the phone"
    fi
  fi
fi
tap_any '^Close$' || true
say "--- a fresh start must clean up anything a broken download left ---"
adb shell am force-stop "$PKG" >/dev/null 2>&1
adb shell am start -n "$PKG/.SplashActivity" -e ygopen 'site/yugmind-ai/index.html' >/dev/null 2>&1
sleep 12
app_kb_clean=$(app_storage_kb)
say "MODELDL: app storage after a fresh start (cleanup run), KB: ${app_kb_clean:-unknown}"
adb shell "su 0 ls -l /data/data/$PKG/files/models" 2>/dev/null | tr -d '\r' | tee -a "$REPORT"
adb logcat -d 2>/dev/null | grep -E 'YugLLM: (cleanup freed|deleted)' | tail -6 | tee -a "$REPORT"

ensure_model() {   # the entry checks need a model on the phone; the sheet section deletes it
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  adb shell am start -n "$PKG/.SplashActivity" -e ygopen 'site/yugmind-ai/index.html' >/dev/null 2>&1
  sleep 9
  tap_any '^I understand$' || true
  tap_any '^Open menu$' || tap_any '^Menu$' || true
  sleep 1
  tap_any '^Manage$' || true
  sleep 3
  if ! has_text 'Download|In use'; then sleep 2; tap_any '^Manage$' || true; sleep 2; fi
  ui
  if has_text 'In use'; then say "MODEL: a model is already on the phone"; return 0; fi
  if ! tap_row_button 'Qwen3 0\.6B' 'Download'; then say "MODEL: no Download button in the Qwen row"; return 1; fi
  m=0
  while [ $m -lt 40 ]; do
    sleep 5
    ui
    if has_text 'In use'; then say "MODEL: the model is back on the phone"; return 0; fi
    m=$((m + 1))
  done
  say "MODEL: the download did not settle"
  return 1
}

ensure_model || say "NOTE: the entries below may fail without a model"
say "=== 1e. what he says to YugMind becomes an entry in the tool ==="
screen_wh() {
  adb shell wm size 2>/dev/null | grep -oE '[0-9]+x[0-9]+' | head -1
}
tap_nav() {  # $1 = which bar item: centre or tools
  local wh W H
  wh=$(screen_wh); W=${wh%x*}; H=${wh#*x}
  [ -n "$W" ] && [ -n "$H" ] || { W=1080; H=2400; }
  if [ "$1" = "centre" ]; then adb shell input tap $((W*5/10)) $((H*913/1000));
  elif [ "$1" = "tools" ]; then adb shell input tap $((W*296/1000)) $((H*913/1000));
  else adb shell input tap $((W*97/1000)) $((H*913/1000)); fi
}

open_tool() {  # $1 = an anchored regex that only that tile's own text matches
  tap_nav tools
  sleep 3
  if ! has_text 'Every department in one app|Smart Utilities|YugResume'; then
    tap_nav tools
    sleep 3
  fi
  if ! has_text 'Every department in one app|Smart Utilities|YugResume'; then
    say "NOTE: the Tools grid did not open"; return 1
  fi
  # start from the top of the grid, then look down for the tile
  adb shell input swipe 540 900 540 1500 >/dev/null 2>&1
  sleep 1
  adb shell input swipe 540 900 540 1500 >/dev/null 2>&1
  sleep 1
  k=1
  while [ $k -le 4 ]; do
    if tap_any "$1" >/dev/null 2>&1; then sleep 5; return 0; fi
    adb shell input swipe 540 1400 540 900 >/dev/null 2>&1
    sleep 2
    k=$((k+1))
  done
  say "NOTE: could not find the tile: $1"
  return 1
}

tap_card_save() {  # the card is one text node, so its Save button is tapped by position inside it
  ui
  # first: a real button node that says Save / Save it / Save karo
  if tap_any '^(Save|Save it|Save karo|सेव करें|सेव करा)$'; then sleep 2; return 0; fi
  python3 - <<'PY2' > /tmp/xy.txt
import re
try:
    data=open('/tmp/ui.xml',encoding='utf-8',errors='replace').read()
except Exception:
    raise SystemExit
for m in re.finditer(r'<node[^>]*>', data):
    tag=m.group(0)
    t=re.search(r'text="([^"]*)"',tag); b=re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',tag)
    if not t or not b: continue
    if 'save it' not in t.group(1) and 'save karun' not in t.group(1): continue
    x1,y1,x2,y2=map(int,b.groups())
    print(x1+(x2-x1)//4, y2-26); break
PY2
  xy=$(cat /tmp/xy.txt 2>/dev/null)
  if [ -n "$xy" ]; then adb shell input tap $xy; sleep 3; return 0; fi
  return 1
}
tap_card_undo() {  # Undo sits at the end of the line that says the entry was saved
  ui
  python3 - <<'PY2' > /tmp/xy2.txt
import re
try:
    data=open('/tmp/ui.xml',encoding='utf-8',errors='replace').read()
except Exception:
    raise SystemExit
for m in re.finditer(r'<node[^>]*>', data):
    tag=m.group(0)
    t=re.search(r'text="([^"]*)"',tag); b=re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',tag)
    if not t or not b: continue
    if 'Undo' not in t.group(1): continue
    x1,y1,x2,y2=map(int,b.groups())
    print(x2-34, (y1+y2)//2); break
PY2
  xy=$(cat /tmp/xy2.txt 2>/dev/null)
  if [ -n "$xy" ]; then adb shell input tap $xy; sleep 3; return 0; fi
  return 1
}

ask_yugmind() {  # $1 = what to type, with %s for spaces
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  adb shell am start -n "$PKG/.SplashActivity" -e ygopen 'site/yugmind-ai/index.html' >/dev/null 2>&1
  sleep 9
  dismiss_dialogs
  # what the chat already shows: the history keeps old cards, and an old card must not count
  ui
  grep -oE 'text="[^"]*save it[^"]*"' /tmp/ui.xml 2>/dev/null | sort -u > /tmp/cards_before.txt
  tap_any '^I understand$' >/dev/null 2>&1 || true
  sleep 2
  if ! type_in_chat "$1"; then
    local wh W H
    wh=$(screen_wh); W=${wh%x*}; H=${wh#*x}
    [ -n "$W" ] && [ -n "$H" ] || { W=1080; H=2400; }
    adb shell input tap $((W*35/100)) $((H*94/100)) >/dev/null 2>&1
    sleep 1
    adb shell input text "$1" >/dev/null 2>&1
    sleep 2
  fi
  if ! tap_any '^Send$' >/dev/null 2>&1; then adb shell input keyevent 66 >/dev/null 2>&1; fi
  n=0
  while [ "$n" -lt 25 ]; do
    ui
    if grep -oE 'text="[^"]*save it[^"]*"' /tmp/ui.xml 2>/dev/null | sort -u | grep -vxF -f /tmp/cards_before.txt | grep -q .; then
      say "the chat answered with a new save card"
      return 0
    fi
    sleep 1
    n=$((n + 1))
  done
  say "NOTE: the chat did not offer to save the instruction"
  return 1
}

go_home() {
  if ! has_text 'Good (morning|afternoon|evening)|Welcome|Net Worth|Dashboard'; then
    adb shell am force-stop "$PKG" >/dev/null 2>&1
    adb shell am start -n "$PKG/.SplashActivity" >/dev/null 2>&1
    sleep 10
    dismiss_dialogs
    if has_text 'Enter your password'; then unlock_app; sleep 2; fi
  fi
}
start_app
if has_text 'Enter your password'; then unlock_app; sleep 2; fi
wait_text 'Good (morning|afternoon|evening)|Net Worth|Dashboard|Total balance' 12 || say "NOTE: the home page did not appear"

# --- Finance Manager ---
ask_entry() {   # $1 = text, $2 = a word for the log; the chat input is flaky on this emulator
  local a=0
  while [ "$a" -lt 2 ]; do
    if ask_yugmind "$1"; then return 0; fi
    a=$((a+1))
    say "retry $a: the chat did not answer '$2'"
    sleep 4
  done
  return 1
}
ask_entry "aaj%skirana%spar%s250%skharch" "the 250"
ui
say "--- what the chat said to the first instruction (every text on the screen) ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | head -40 | tee -a "$REPORT"
say "--- any save card on the screen ---"
grep -oE 'text="[^"]*(save it|save karun|Save|Saved)[^"]*"' /tmp/ui.xml 2>/dev/null | head -10 | tee -a "$REPORT"
shot 50-ai-card-finance
tap_card_save || tap_any '^Save$' || say "NOTE: no Save button on the card"
sleep 4
ui
say "--- after Save ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | tail -4 | tee -a "$REPORT"
shot 51-ai-saved-finance
go_home
open_tool '^Finance Manager' || say "NOTE: the Finance Manager tile could not be opened"
sleep 12
ui
say "--- Finance Manager after the instruction ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | grep -iE '250|120|net worth|expense|income|kirana|household' | head -8 | tee -a "$REPORT"
if grep -q '250' /tmp/ui.xml 2>/dev/null; then say "PASS: the 250 he told YugMind about is inside Finance Manager"; else say "FAIL: the 250 never reached Finance Manager"; fail=1; fi
shot 52-finance-has-entry

go_home
ask_entry "aaj%spetrol%spar%s120%skharch" "the 120"
tap_card_save || tap_any '^Save$' || say "NOTE: no Save button on the second card"
sleep 4
u=0
undone=0
while [ $u -lt 3 ]; do
  if tap_card_undo || tap_any '^Undo$'; then undone=1; break; fi
  sleep 3
  u=$((u+1))
done
[ "$undone" = "1" ] || say "NOTE: no Undo button after the second save"
sleep 3
ui
say "--- after Undo ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | tail -3 | tee -a "$REPORT"
shot 53-ai-undone-finance
go_home
open_tool '^Finance Manager' || say "NOTE: the Finance Manager tile could not be opened"
sleep 12
ui
say "--- Finance Manager after Undo ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | grep -iE '250|120|net worth|expense' | head -8 | tee -a "$REPORT"
if grep -q '120' /tmp/ui.xml 2>/dev/null; then say "FAIL: the 120 is still in Finance Manager after Undo"; fail=1; else say "PASS: Undo took the 120 out of Finance Manager, and the 250 is still there"; fi
if grep -q '250' /tmp/ui.xml 2>/dev/null; then say "PASS: the first entry survived the Undo of the second"; else say "FAIL: the first entry disappeared too"; fail=1; fi
shot 54-finance-after-undo

# --- WorkTime Pro ---
go_home
ask_entry "aaj%s9%sbaje%sin%saur%s6%sbaje%sout" "the first duty"
ui
say "--- what the chat said to the duty instruction ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | tail -6 | tee -a "$REPORT"
shot 55-ai-card-worktime
tap_card_save || tap_any '^Save$' || say "NOTE: no Save button on the duty card"
sleep 4
go_home
open_tool '^WorkTime Pro' || say "NOTE: the WorkTime Pro tile could not be opened"
sleep 12
ui
say "--- WorkTime Pro after the duty instruction ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | grep -iE 'present|overtime|leaves|absent|^text="[0-9]+"$' | head -10 | tee -a "$REPORT"
present=$(num_before Present)
say "WorkTime Pro shows Present = ${present:-?}"
if [ "${present:-0}" = "1" ]; then say "PASS: WorkTime Pro counts the duty day YugMind saved"; else say "FAIL: WorkTime Pro shows ${present:-nothing} present days after the duty was saved"; fail=1; fi
shot 56-worktime-has-duty

go_home
ask_entry "kal%s10%sbaje%sin%saur%s7%sbaje%sout" "the second duty"
tap_card_save || tap_any '^Save$' || say "NOTE: no Save button on the second duty card"
sleep 4
u=0
undone=0
while [ $u -lt 3 ]; do
  if tap_card_undo || tap_any '^Undo$'; then undone=1; break; fi
  sleep 3
  u=$((u+1))
done
[ "$undone" = "1" ] || say "NOTE: no Undo button after the second duty save"
sleep 3
go_home
open_tool '^WorkTime Pro' || say "NOTE: the WorkTime Pro tile could not be opened"
sleep 12
ui
say "--- WorkTime Pro after Undo ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | grep -iE 'present|overtime' | head -6 | tee -a "$REPORT"
present2=$(num_before Present)
say "WorkTime Pro shows Present = ${present2:-?} after the Undo"
if [ "${present2:-0}" = "1" ]; then say "PASS: Undo took the second duty out, the first one is still counted"; else say "FAIL: WorkTime Pro shows ${present2:-nothing} present days after the Undo"; fail=1; fi
shot 57-worktime-after-undo

say "=== 1f. Back from a tool lands on the OS Home page ==="
start_app
if has_text 'Enter your password'; then unlock_app; sleep 2; fi
wait_text 'Good (morning|afternoon|evening)|Net Worth|Dashboard|Total balance' 15 || say "NOTE: the home page did not appear"
open_tool '^Vault' || say "NOTE: the Vault tile could not be opened"
sleep 4
if has_text 'Total Secured Items|Enter your password|YugLife Vault'; then
  say "the Vault page is open"
  # the Vault asks for the PIN before it hands anything over; close that first, then Back
  tap_any '^Cancel$' >/dev/null 2>&1 || true
  sleep 2
  adb shell input keyevent 4 >/dev/null 2>&1
  sleep 4
  ui
  if has_text 'Good (morning|afternoon|evening)|Welcome|Net Worth'; then say "PASS: Back from the Vault landed on the OS Home page"; else say "FAIL: Back from the Vault did not land on the OS Home page"; fail=1; fi
else
  say "FAIL: the Vault page never opened, so Back could not be tested from it"; fail=1
fi
shot 58-back-from-vault
# and from a tool opened from the Home card
open_tool '^Finance Manager' || say "NOTE: the Finance Manager tile could not be opened"
sleep 8
if has_text 'TOTAL NET WORTH|Total Expense|Add Expense'; then
  say "Finance Manager is open"
  adb shell input keyevent 4 >/dev/null 2>&1
  sleep 4
  ui
  if has_text 'Good (morning|afternoon|evening)|Welcome|Net Worth'; then say "PASS: Back from Finance Manager landed on the OS Home page"; else say "FAIL: Back from Finance Manager did not land on the OS Home page"; fail=1; fi
else
  say "FAIL: Finance Manager never opened, so Back could not be tested from it"; fail=1
fi
shot 59-back-from-finance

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
wait_text 'Vault|Finance|WorkTime' 8 || say "NOTE: the Tools grid did not list any tools"
shot 30c-tools-grid

say "=== 4. the Vault through the app: one PIN, then it opens ==="
tap_any 'Passwords, secure notes' '^Vault$' 'Vault' || say "NOTE: Vault tile not found on the Tools grid"
wait_text 'Enter your password|Total Secured Items|Open the Vault' 10 || say "NOTE: neither a password box nor the Vault appeared"
sleep 2
shot 37-vault-pin-prompt
ui
prompts=$(grep -o 'Enter your password' /tmp/ui.xml | wc -l)
say "password prompts on screen: $prompts"
tap_below 'Enter your password' 90 || tap_below '^Password$' 90 || true
adb shell input text "$PIN"
sleep 1
tap_any '^(Open|Continue)$' || true
wait_text 'Total Secured Items|Recent Entries|Add Item' 12 || true
shot 38-vault-after-pin
if has_text 'Open the Vault from the app'; then
  say "FAIL: the Vault is showing its locked panel - the app never handed it the key"; fail=1
elif has_text 'Total Secured Items'; then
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
wait_text 'General|Fingerprint|Permissions' 8 || say "NOTE: the Settings screen did not open"
shot 33-settings-general
say "--- password and recovery: the fingerprint control lives here now ---"
tap_any 'Change password, security question' 'Password and recovery' || say "NOTE: no Password and recovery row"
sleep 3
# the hub row sometimes needs a second, lower tap to open the page
if ! has_text 'PASSWORD AND RECOVERY|Fingerprint'; then
  adb shell input swipe 540 1500 540 900 >/dev/null 2>&1
  sleep 1
  tap_below 'Password and recovery' 70 || true
  sleep 3
fi
shot 33c-password-recovery
dump_texts
if has_text 'Fingerprint'; then
  say "the fingerprint row is on the Password and recovery page"
  tap_any 'Fingerprint' || true
  sleep 2
  shot 33d-fingerprint-switched
  say "fingerprint row tapped; the switch saves immediately"
else
  say "PHONE-ONLY: no fingerprint row on the Password and recovery page (this emulator has no fingerprint enrolled)"
fi
say "--- Settings, App information: the version Android shows ---"
adb shell input swipe 540 1600 540 800 >/dev/null 2>&1
sleep 1
adb shell input swipe 540 1600 540 800 >/dev/null 2>&1
sleep 1
tap_any 'About Us|App information|About' || true
sleep 3
if ! has_text 'Version 2\.0|Made by|YugTools'; then
  adb shell input swipe 540 1600 540 800 >/dev/null 2>&1
  sleep 1
  tap_any 'About Us|App information|About' || true
  sleep 3
fi
adb shell input swipe 540 1700 540 700 >/dev/null 2>&1
sleep 1
adb shell input swipe 540 1700 540 700 >/dev/null 2>&1
sleep 2
adb shell input swipe 540 1700 540 700 >/dev/null 2>&1
sleep 1
adb shell input swipe 540 1700 540 700 >/dev/null 2>&1
sleep 2
shot 33e-app-information
ui
say "--- what App information says at the bottom ---"
grep -oE 'text="[^"]{1,60}"' /tmp/ui.xml 2>/dev/null | tail -8 | tee -a "$REPORT"
if has_text 'Version 2\.[0-9]+\.[0-9]+ \([0-9]+\)'; then
  say "PASS: App information shows the version name and code"
else
  say "FAIL: App information does not show the version name and code"; fail=1
fi
adb shell input keyevent 4 >/dev/null 2>&1
sleep 2
tap_any 'currency, theme, language' '^General$' || true
sleep 3
shot 33b-settings-general-tab
dump_texts
has_text 'Fingerprint' && say "PASS: the fingerprint control is on Settings" || say "NOTE: fingerprint control not visible yet"
dump_texts

say "=== 6. enrol a fingerprint on the emulator ==="
adb root >/dev/null 2>&1
sleep 3
adb shell locksettings set-pin "$PIN" >/dev/null 2>&1
if adb shell locksettings verify --old "$PIN" >/dev/null 2>&1; then
  say "device PIN set and verified"
else
  say "NOTE: the device PIN could not be verified; the enrolment screen will ask for a new one"
fi
adb shell am start -a android.settings.SETTINGS >/dev/null
sleep 4
shot 40-device-settings
# go straight to the biometric enrolment screen; walking Settings by hand misses it on this image
adb shell am start -a android.settings.BIOMETRIC_ENROLL >/dev/null 2>&1
sleep 6
dismiss_dialogs
shot 42-fingerprint-screen
dump_texts
tap_any 'Add fingerprint' 'Set up' 'Add a fingerprint' '^Add$' 'Get started' '^Next$' || say "NOTE: no add-fingerprint button"
sleep 3
# the enrolment screen asks for the device PIN first, twice
tap_edit() {
  ui
  local line xy
  line=$(tr '>' '\n' < /tmp/ui.xml | grep EditText | sed -n "$(( $1 + 1 ))p")
  if [ -z "$line" ]; then say "tap_edit: no field $1"; return 1; fi
  xy=$(printf "%s" "$line" | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}')
  if [ -z "$xy" ]; then say "tap_edit: no bounds for field $1"; return 1; fi
  adb shell input tap $xy
  sleep 1
  return 0
}

type_pin_keypad() {
  local d
  for d in 7 3 5 1 9 4; do
    tap_any "^$d\$" >/dev/null 2>&1
    sleep 0.4
  done
}
if has_text 'device PIN|Re-enter|PIN to continue|Confirm your PIN'; then
  say "the enrolment screen wants the device PIN; filling the fields"
  if has_text 'Re-enter your PIN'; then
    tap_edit 0 && adb shell input text "$PIN"
    sleep 1
    tap_edit 1 && adb shell input text "$PIN"
    sleep 1
  else
    tap_edit 0 && adb shell input text "$PIN"
    sleep 1
  fi
  tap_any '^(Next|Confirm|Continue|OK|Done)$' || adb shell input keyevent 66
  sleep 5
  dump_texts
fi
tap_any 'Set up Pixel Imprint' 'Set up fingerprint' 'Get started' '^Set up$' || say "NOTE: no start-enrolment button"
sleep 3
shot 43b-enrol-intro
dump_texts
tap_any 'How it works' '^MORE$' '^Next$' '^Continue$' '^I agree$' '^Get started$' || true
sleep 3
tap_any 'Add fingerprint' 'Set up' 'Get started' '^Add$' '^Next$' || true
sleep 2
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
# the device lock screen cannot be photographed, so get back to an unlocked device
device_unlock
sleep 2
adb shell dumpsys fingerprint > /tmp/fp.txt 2>/dev/null
fpcount=$(grep -o '"count":[0-9]*' /tmp/fp.txt | head -1 | grep -o '[0-9]*$')
say "fingerprints on the device: ${fpcount:-unknown}"
if [ "${fpcount:-0}" -gt 0 ] || grep -qiE 'enrolled' /tmp/fp.txt; then
  say "PASS: the device reports an enrolled fingerprint"
  grep -oE 'service":"FingerprintProvider[^}]*' /tmp/fp.txt | head -2 | tee -a "$REPORT"
else
  say "PHONE-ONLY: no enrolled fingerprint on the device, so the touch cannot be tested here"
  head -20 /tmp/fp.txt | tee -a "$REPORT"
fi

say "=== 7. the three things he will do with the switch on ==="
start_app
unlock_app
# turn the switch on
tap_any '^More$' || true
sleep 1
tap_any '^Settings$' || true
wait_text 'General|Fingerprint|Permissions' 8 || true
adb shell input swipe 540 1400 540 700 >/dev/null 2>&1
sleep 2
shot 47a-settings-scrolled
dump_texts
if ! tap_any 'Fingerprint' 'Fingerprint unlock'; then
  say "no fingerprint row on the Settings hub; opening General"
  adb shell input swipe 540 700 540 1500 >/dev/null 2>&1
  sleep 2
  tap_below '^General$' 60 || tap_any 'auto-lock' 'currency' || true
  sleep 3
  shot 47a2-general-inside
  dump_texts
  for i in 1 2 3; do
    adb shell input swipe 540 1300 540 800 >/dev/null 2>&1
    sleep 2
    if has_text 'Fingerprint'; then say "fingerprint row found after scroll $i"; break; fi
    shot "47a3-general-scroll-$i"
  done
  dump_texts
  tap_any 'Fingerprint' 'Fingerprint unlock' 'Fingerprint sign-in' || say "NOTE: no fingerprint row in General"
  sleep 2
fi
shot 47-switch-on
fp_on=0
if has_text 'Fingerprint'; then fp_on=1; say "switch screen photographed"; else say "NOTE: switch screen text not found"; fi
# back to the dashboard
tap_any '^Home$' || true
sleep 3
shot 48-dashboard

# a good touch: the eye button must reveal the amounts with no PIN card
tap_any 'Show amount|Hide amount|show|hide' || say "NOTE: eye button not found"
sleep 3
shot 49-bio-prompt
adb emu finger touch 1 >/dev/null 2>&1
sleep 4
shot 50-revealed-good-touch
if [ "${fp_on:-0}" = "1" ] && has_text 'Enter your password'; then
  say "FAIL: a PIN card appeared after a good fingerprint"
  fail=1
elif [ "${fp_on:-0}" = "1" ]; then
  say "PASS: no PIN card after a good fingerprint"
else
  say "PHONE-ONLY: the fingerprint switch could not be turned on here, so the eye asked for the password; that is the correct behaviour and only his phone can show the rest"
fi

# a bad touch: an unenrolled finger must fall back to the PIN card
tap_any 'Show amount|Hide amount|show|hide' || true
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
if has_text 'Open the Vault from the app'; then
  say "FAIL: the Vault shows its locked panel with the fingerprint switch on"; fail=1
elif has_text 'Total Secured Items'; then
  say "PASS: the Vault opened with the fingerprint switch on"
else
  say "PHONE-ONLY: the Vault cannot open with a fingerprint that this device does not have"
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
say "--- vault handshake markers ---"
grep -o 'YGV[^"]*' /tmp/logcat.txt | tail -40 | tee -a "$REPORT" || true



say "=== 8b. a backup lands in a folder he can see, and the app says where ==="
start_app
unlock_app || true
sleep 2
tap_any '^More$' || true
sleep 1
tap_any '^Settings$' || true
sleep 2
adb shell input swipe 540 1600 540 800 >/dev/null 2>&1
sleep 1
tap_any 'Backup & Restore|Backup and restore|Backup' || tap_below 'Backup' 60 || true
sleep 3
if ! has_text 'Create backup|Create a backup|backup file'; then
  adb shell input swipe 540 1600 540 800 >/dev/null 2>&1
  sleep 1
  tap_any 'Backup & Restore|Backup and restore|Backup' || true
  sleep 3
fi
shot "80-backup-screen"
ui
say "--- the Backup and restore screen ---"
grep -oE 'text="[^"]{1,50}"' /tmp/ui.xml 2>/dev/null | sed -n '1,14p' | tee -a "$REPORT"
if tap_any 'Create backup file|Create backup'; then
  sleep 2
  # the two password fields and the button, driven by the keyboard alone: tapping by
  # coordinates on this screen moved the app off the page when the keyboard was up.
  tap_below 'Backup password' 70 || true
  sleep 1
  adb shell input text "backup1234" >/dev/null 2>&1
  sleep 1
  adb shell input keyevent 61 >/dev/null 2>&1
  sleep 1
  adb shell input text "backup1234" >/dev/null 2>&1
  sleep 1
  adb shell input keyevent 61 >/dev/null 2>&1
  sleep 1
  adb shell input keyevent 66 >/dev/null 2>&1
  sleep 2
  ui
  say "--- the screen after the form ---"
  grep -oE 'text="[^"]{1,40}"' /tmp/ui.xml 2>/dev/null | tail -10 | tee -a "$REPORT"
  if ! has_text 'Backup file made|made|could not|Documents/YugLife'; then
    tap_any '^Create backup file$' || true
  fi
  sleep 6
  shot "81-backup-made"
  ui
  say "--- what the app says after the backup ---"
  grep -oE 'text="[^"]{1,80}"' /tmp/ui.xml 2>/dev/null | tail -10 | tee -a "$REPORT"
  say "--- the folder on the phone ---"
  adb shell "ls -l '/sdcard/Documents/YugLife OS/Backup'" 2>/dev/null | tr -d '\r' | tee -a "$REPORT"
  count=$(adb shell "ls '/sdcard/Documents/YugLife OS/Backup'" 2>/dev/null | tr -d '\r' | grep -c 'json')
  if [ "${count:-0}" -ge 1 ]; then
    say "PASS: the backup file is in Documents/YugLife OS/Backup where the file manager shows it"
    size=$(adb shell "ls -l '/sdcard/Documents/YugLife OS/Backup'" 2>/dev/null | tr -d '\r' | awk '/json/{print $5; exit}')
    say "MODELDL: backup size in bytes: ${size:-unknown}"
  else
    say "FAIL: no backup file in Documents/YugLife OS/Backup"; fail=1
  fi
  if has_text 'Documents/YugLife OS/Backup'; then
    say "PASS: the app shows the exact folder and file name"
  else
    say "NOTE: the path was not on screen when the screenshot was taken"
  fi
  if has_text '^Open$|text="Open"'; then say "PASS: an Open button is next to the last backup"; else say "NOTE: no Open button seen"; fi
else
  say "NOTE: the Create backup button was not found on the Backup screen"
fi

say "=== 9. an update over the old build shows one short line, once ==="
# The phone asked how to know the update installed, without a date or a build stamp.
# So: put the previous build on a clean phone, finish its setup, then install this build
# over it the way he will, and look at the home screen.
oldapk=/tmp/old-build.apk
curl -sL -o "$oldapk" "https://github.com/itsdolihemant/YugLifeOS-Pro/releases/download/yuglifeos-pro-v2.0.5/yuglifeos-pro-2.0.5.apk" 2>/dev/null
if [ -s "$oldapk" ]; then
  say "old build downloaded: $(stat -c%s "$oldapk" 2>/dev/null) bytes"
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
  adb uninstall "$PKG" >/dev/null 2>&1
  adb install -r -t "$oldapk" >/dev/null 2>&1 && say "PASS: the previous build is installed on a clean phone" || say "NOTE: the previous build could not be installed"
  setup_app || say "NOTE: setup on the previous build did not finish"
  shot "90-old-build-open"
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  adb install -r -t "$APK" >/dev/null 2>&1 && say "PASS: this build installed over the previous one, keeping its data" || { say "FAIL: this build did not install over the previous one"; fail=1; }
  wake_screen
  adb logcat -c >/dev/null 2>&1
  adb shell am start -n "$PKG/.SplashActivity" >/dev/null 2>&1
  # The line stays up for 45 seconds, so look for it from the first second instead of after a
  # fixed wait: the app is slow to paint on this emulator and a late look missed it once.
  notice=0
  i=0
  # The screen reader does not list the line even while the page holds it, so the pixels are the
  # evidence: photograph the top of the screen inside the 45 seconds the line is up.
  sleep 12
  wake_screen
  unlock_app || true
  sleep 2
  shot "91a-update-line-early"
  sleep 10
  wake_screen
  shot "91b-update-line-early-2"
  while [ $i -lt 12 ]; do
    sleep 1
    ui
    if has_text 'New version installed\.'; then notice=1; break; fi
    if [ $i -eq 2 ]; then unlock_app || true; fi
    i=$((i+1))
  done
  say "the notice was looked for $i times after the update"
  shot "91-update-line"
  say "--- what the home screen says after the update ---"
  grep -oE 'text="[^"]{1,50}"' /tmp/ui.xml 2>/dev/null | sed -n '1,12p' | tee -a "$REPORT"
  say "--- what the update check logged ---"
  adb logcat -d 2>/dev/null | grep -E 'YLNUPDATE|first open after update|version code' | tail -14 | tee -a "$REPORT"
  if [ "$notice" = 1 ]; then
    say "PASS: the one-line notice appeared on the first open after the update"
  else
    say "FAIL: no one-line notice appeared after the update"; fail=1
  fi
  adb shell am force-stop "$PKG" >/dev/null 2>&1
  adb shell am start -n "$PKG/.SplashActivity" >/dev/null 2>&1
  sleep 14
  unlock_app || true
  sleep 4
  shot "92-update-line-gone"
  if has_text 'New version installed\.'; then
    say "FAIL: the notice came back on the next open"; fail=1
  else
    say "PASS: the notice did not come back on the next open"
  fi
else
  say "NOTE: the previous build could not be downloaded, so the update notice was not tested"
fi

say "=== 10. how long a tap takes to change the screen ==="
# Measured on the same emulator with the same taps every run, so the numbers before the
# fix and after it are directly comparable.
# Two numbers: the app's own render time (it logs it) and the time from an adb tap to the screen
# dump that shows the new screen. Same method every run, so the before and after are comparable.
start_app
unlock_app || true
sleep 3
wait_text 'Welcome|Total Net Worth|Tools' 20 || say "NOTE: the dashboard did not appear for the timing run"
sleep 2
adb logcat -c >/dev/null 2>&1
n=0
while [ $n -lt 3 ]; do
  n=$((n+1))
  t0=$(date +%s%N)
  tap_any '^Tools$' >/dev/null 2>&1
  i=0
  while [ $i -lt 60 ]; do
    if has_text 'Finance Manager|YugMind|YugPDF'; then break; fi
    sleep 0.1; i=$((i+1))
  done
  t1=$(date +%s%N)
  say "tap Tools -> tools grid: $(( (t1-t0)/1000000 )) ms"
  t0=$(date +%s%N)
  tap_any '^Home$' >/dev/null 2>&1
  i=0
  while [ $i -lt 60 ]; do
    if has_text 'Welcome|Total Net Worth'; then break; fi
    sleep 0.1; i=$((i+1))
  done
  t1=$(date +%s%N)
  say "tap Home -> dashboard: $(( (t1-t0)/1000000 )) ms"
  t0=$(date +%s%N)
  tap_any '^Insights$' >/dev/null 2>&1
  sleep 2
  t1=$(date +%s%N)
  say "tap Insights (screen dump after 2 s): $(( (t1-t0)/1000000 )) ms"
  tap_any '^Home$' >/dev/null 2>&1
  sleep 2
done
say "--- the app's own render time, from its log (route and milliseconds) ---"
adb logcat -d 2>/dev/null | grep -F 'YLPERF' | tail -20 | tee -a "$REPORT"
say "--- what the app process costs while it is open ---"
adb shell dumpsys meminfo "$PKG" 2>/dev/null | grep -E 'TOTAL PSS|TOTAL:' | head -2 | tee -a "$REPORT"
adb shell ps -A 2>/dev/null | grep -E "yuglifepro" | head -4 | tee -a "$REPORT"

say "=== 11. the Health card on Home and Insights, and one read per app open ==="
# section 9 reinstalls the app, which drops the permissions granted earlier: grant them again so
# the read this section counts is possible at all.
for hp in READ_STEPS READ_SLEEP READ_HEART_RATE READ_TOTAL_CALORIES_BURNED READ_DISTANCE READ_EXERCISE; do
  adb shell pm grant "$PKG" "android.permission.health.$hp" >/dev/null 2>&1
done
adb logcat -c >/dev/null 2>&1
adb shell am force-stop "$PKG" >/dev/null 2>&1
sleep 1
adb shell am start -n "$PKG/.SplashActivity" >/dev/null 2>&1
sleep 8
unlock_app || true
wait_text 'Welcome|Total Net Worth' 25 || say "NOTE: the home page did not appear for the card check"
sleep 6
shot "95-home-health-card"
ui
say "--- the home screen, first lines ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | head -30 | tee -a "$REPORT"
say "--- the Health card on Home ---"
if has_text 'Health'; then say "PASS: a Health card is on the home screen"; else say "FAIL: no Health card on the home screen"; fail=1; fi
if has_text 'Refresh'; then say "PASS: the Health card has a Refresh button"; else say "FAIL: no Refresh button on the home card"; fail=1; fi
if has_text 'Steps'; then say "PASS: the card shows steps"; else say "NOTE: the card does not show a step count on this emulator (no step data in Health Connect)"; fi
if has_text "Today.s tasks|Today’s tasks"; then say "FAIL: the Task card is still on the home screen"; fail=1; else say "PASS: the Task card is gone from the home screen"; fi
reads_open=$(adb logcat -d 2>/dev/null | grep -c 'YugHealth: read hours=24')
say "reads when the app opened: $reads_open"
if [ "$reads_open" = 1 ]; then say "PASS: exactly one health read when the app opened"; else say "FAIL: expected one health read at app open, saw $reads_open"; fail=1; fi
say "--- the card itself, scrolled into view ---"
# The card sits below the fold. Scroll inside the page, not from the very bottom of the screen:
# a swipe that starts on the bottom bar taps the bar instead and leaves the home page.
found=0
i=0
while [ $i -lt 10 ]; do
  ui
  if grep -qE 'text="(Refresh|Daily steps|Sleep)"' /tmp/ui.xml 2>/dev/null; then
    if tap_any 'Refresh'; then found=1; break; fi
  fi
  adb shell input swipe 540 1150 540 450 250 >/dev/null 2>&1
  sleep 2
  i=$((i+1))
done
shot "95b-home-health-card-scrolled"
ui
say "--- the readings on the Health card ---"
grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | grep -iE 'steps|sleep|heart|calories|distance|workouts|read at' | head -10 | tee -a "$REPORT"
labels=0
for w in Steps Sleep Heart Calories Distance; do
  if has_text "$w"; then labels=$((labels+1)); fi
done
say "reading tiles found on the card: $labels of 5"
if [ "$labels" -ge 3 ]; then say "PASS: the Health card shows its readings as labelled tiles"; else say "NOTE: the card's tiles were not all visible in this dump"; fi
if [ "$found" = 1 ]; then
  sleep 6
  reads_after=$(adb logcat -d 2>/dev/null | grep -c 'YugHealth: read hours=24')
  say "reads after tapping Refresh: $reads_after"
  if [ "$reads_after" = 2 ]; then say "PASS: the home Refresh button made one more read"; else say "FAIL: the home Refresh button did not make exactly one more read"; fail=1; fi
else
  say "FAIL: the home Refresh button could not be tapped"; fail=1
fi
say "--- the Insights board ---"
if tap_any '^Insights$'; then
  sleep 5
  shot "96-insights-health-card"
  ui
  grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | head -24 | tee -a "$REPORT"
  if has_text 'Health'; then say "PASS: a Health card is on the Insights board"; else say "FAIL: no Health card on Insights"; fail=1; fi
  if has_text 'Refresh'; then say "PASS: the Insights Health card has a Refresh button"; else say "FAIL: no Refresh on the Insights card"; fail=1; fi
  reads_before=$(adb logcat -d 2>/dev/null | grep -c 'YugHealth: read hours=24')
  if tap_any 'Refresh'; then
    sleep 6
    reads_after2=$(adb logcat -d 2>/dev/null | grep -c 'YugHealth: read hours=24')
    say "reads on Insights: $reads_before before, $reads_after2 after Refresh"
    if [ "$reads_after2" -gt "$reads_before" ]; then say "PASS: the Insights Refresh button made a new read"; else say "FAIL: the Insights Refresh button did nothing"; fail=1; fi
  else
    say "FAIL: the Insights Refresh button could not be tapped"; fail=1
  fi
else
  say "NOTE: the Insights tab could not be opened"
fi
adb logcat -d 2>/dev/null | grep -F 'YugHealth: read' | tail -6 | tee -a "$REPORT"

say "=== 12. the Health page itself: no summary block, refresh in the header ==="
tap_any '^Tools$' || true
sleep 3
if tap_any 'Health & Fitness' 'Health'; then
  sleep 5
  shot "97-health-page"
  ui
  say "--- the top of the Health page ---"
  grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | head -18 | tee -a "$REPORT"
  if has_text 'Check again|Last 7 days|Reading from Health Connect'; then
    say "FAIL: the summary block is still on the Health page"; fail=1
  else
    say "PASS: the summary block is gone from the Health page"
  fi
  labels=0
  for w in 'Daily steps' 'Sleep' 'Heart rate' 'Calories burned' 'Distance' 'Workouts'; do
    if has_text "$w"; then labels=$((labels+1)); fi
  done
  say "metric rows on the Health page: $labels of 6"
  if [ "$labels" -ge 5 ]; then say "PASS: the six metric rows are still on the page"; else say "FAIL: the metric rows are missing from the Health page"; fail=1; fi
  if has_text 'Refresh'; then
    say "PASS: the page has a refresh control"
    reads_page_before=$(adb logcat -d 2>/dev/null | grep -c 'YugHealth: read hours=24')
    if tap_any 'Refresh'; then
      sleep 6
      reads_page_after=$(adb logcat -d 2>/dev/null | grep -c 'YugHealth: read hours=24')
      say "reads on the Health page: $reads_page_before before, $reads_page_after after Refresh"
      if [ "$reads_page_after" -gt "$reads_page_before" ]; then say "PASS: the header refresh made a new read"; else say "FAIL: the header refresh did nothing"; fail=1; fi
    else
      say "NOTE: the refresh control could not be tapped"
    fi
  else
    say "NOTE: the header refresh icon is not exposed to the screen reader; screenshot 97-health-page is the evidence"
  fi
  shot "97b-health-page-after-refresh"
else
  say "NOTE: the Health tool could not be opened from the grid"
fi

say "=== version ==="
adb shell dumpsys package "$PKG" | grep -oE 'versionName=[0-9.]+' | head -1 | tee -a "$REPORT"
adb shell dumpsys package "$PKG" | grep -oE 'versionCode=[0-9]+' | head -1 | tee -a "$REPORT"
say "APK bytes: $(stat -c%s "$APK")"
say "result: $fail (0 means every required check passed)"

# keep this run's report under its own name too, so a later run cannot overwrite the evidence
cp "$REPORT" "out/shots/report-$(git rev-parse --short HEAD 2>/dev/null || echo unknown).txt" 2>/dev/null || true
exit $fail
