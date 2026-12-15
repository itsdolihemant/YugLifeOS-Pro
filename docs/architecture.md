# YugLife OS Pro — Architecture

Phase 2 of the master development prompt. This is the plan the code follows. It is written after the Phase 1 audit, so every decision here answers something the old projects actually do.

Status: approved shape, being built. Phases 3 to 14 fill it in.

---

## 1. What the app is, in engineering terms

One offline-first personal app with nine departments, one main password, one encrypted backup, and no server of ours.

- **Core:** static HTML, CSS and JavaScript. No framework, no build step, no CDN. Everything runs from the device.
- **Platform:** the same core runs in a browser (the live preview) and inside a thin Android shell that adds what a browser cannot do: notifications, the step counter, location, contacts, and saving files. This is the same shape the Lite app already proves works.
- **Data:** one IndexedDB database on the device, encrypted record by record with AES-256-GCM under a key that only the main password (or the recovery key) can unwrap.
- **No network** except for weather, AQI, and the parts of YugMind AI the user explicitly sends out. Every other screen works with the radio off.

Why not a fully native Kotlin app: the owner asked for a link he can open at any time while it is built, and the nine departments are forms, lists and local maths that a browser does well. The native shell is where the four hardware permissions live. If a department ever needs native drawing (a PDF canvas is the candidate), that gets a bridge method, not a second app.

## 2. Layers

```
+-----------------------------------------------------------+
|  Screens (one per department, plus shell screens)          |
|  Dashboard · Tools · Insights · More · Settings · drawers   |
+-----------------------------------------------------------+
|  Design system: tokens + components (no per-screen CSS)     |
+-----------------------------------------------------------+
|  Department modules (domain logic, pure functions)          |
|  finance · health · vault · utilities · resume · worktime   |
|  yugpdf · yugmind · hub                                     |
+-----------------------------------------------------------+
|  Core services                                              |
|  ModuleRegistry · DataManager · Crypto · BackupManager      |
|  Permissions · Reminders · Router · i18n · Build            |
+-----------------------------------------------------------+
|  Storage adapters            |  Platform bridge             |
|  IndexedDB (encrypted)       |  window.YugNative (Android)  |
|  in-memory session cache     |  web fallback (no-ops)       |
+-----------------------------------------------------------+
```

Rules that keep it honest:

1. A screen never touches storage directly. It asks a module.
2. A module never touches the DOM. It takes plain data and returns plain data.
3. Only `Crypto` holds the data key, and only in memory.
4. Only `BackupManager` may read every module at once.
5. Anything the platform cannot do (step counter in a browser) reports "not available here", never a fake value.

## 3. Data model

One database: `yuglife-pro`, version 1, one object store per module. A record is a small clear envelope around an encrypted payload.

```json
{
  "id": "fin_tx_01J...",
  "module": "finance",
  "type": "transaction",
  "schema": 1,
  "createdAt": "2026-12-15T09:12:00+05:30",
  "updatedAt": "2026-12-15T09:12:00+05:30",
  "iv": "base64 12-byte nonce, unique per write",
  "ct": "base64 AES-256-GCM ciphertext of the payload"
}
```

- **Encrypted:** every field a person typed: amounts, names, notes, passwords, medical records, resume text, chat.
- **Clear:** only what the app needs to find a record: `id`, `module`, `type`, `schema`, timestamps.
- **Indexes:** `id` (primary key) and a compound index on `module` + `type`. Dates and amounts live inside the payload, so a module sorts and filters in memory. At personal-app sizes (tens of thousands of rows at worst) this is instant and it keeps every search term encrypted.
- **Why IndexedDB and not localStorage:** the old app hit the 5 MB localStorage ceiling and stored one huge string per tool, so every save rewrote everything. IndexedDB gives per-record writes, transactions, and room for a decade of entries.
- **Blobs** (a resume photo, a PDF the user chooses to keep) go in a separate `files` store, encrypted the same way, with a size cap and an explicit "keep a copy in the app" toggle.

### Module contract

Every department exposes the same shape, so the dashboard, the backup and the migration never need special cases:

```js
{
  id: "finance",
  title: "Finance Manager",
  schema: 1,
  status: "planned" | "building" | "ready",
  migrate(fromVersion, record) -> record | null,
  list(filter) -> Promise<record[]>,
  get(id), put(record), remove(id),
  summary(period) -> plain object,     // for the dashboard
  export() -> { schema, records },      // for BackupManager
  import(payload, mode) -> { added, updated, skipped },
  verify() -> { count, checksum }       // for restore verification
}
```

`ModuleRegistry` holds them. A module that is not built yet is registered with `status: "planned"` and returns empty results, which is how the dashboard shows an honest empty state instead of invented numbers.

### Store map

| Store | Department | Main record types |
|---|---|---|
| `meta` | core | settings, lock record, wrapped keys, recovery record, snapshots, build info |
| `finance` | Finance Manager | transaction, account, lend, borrow, budget, goal, recurring, household item |
| `health` | Health & Fitness | weight, water, meal, workout, sleep, bp, sugar, medicine, reminder, goal |
| `vault` | Vault | credential, note, wifi, license, id document |
| `utilities` | Smart Utilities | note, task, contact, calendar event, calculator history |
| `resume` | Resume Builder | resume, template choice |
| `worktime` | WorkTime Pro | profile, attendance day, leave, salary slip |
| `yugpdf` | YugPDF | settings, recent file metadata, tool presets (PDF bytes are never stored unless the user asks) |
| `yugmind` | YugMind AI | chat thread, message, consent flags, local summaries |
| `hub` | YugTools Hub | favourites, recents, tool catalogue overrides |

Cross-department reads (dashboard, YugMind) go through `DataManager.summary()` which asks each module for its own summary. A module can never read another module's records, and nothing leaves the device to build a summary.

## 4. Security architecture

One password for the whole app. Nothing else asks for a password.

### Setup

1. User picks a numeric password, 6 to 16 digits, entered twice. Rejected outside that range.
2. Random 16-byte salt for the password, 16-byte salt for the recovery key.
3. **Data key (DEK):** 256 random bits from `crypto.getRandomValues`, never derived from the password.
4. **Password key (KEK-pw):** PBKDF2-SHA256, 210 000 iterations, over the password and its salt, used only to wrap the DEK.
5. **Recovery key:** 160 random bits shown once as 8 groups of 5 Crockford base32 characters. Its own PBKDF2 salt makes KEK-rec, which wraps the DEK a second time.
6. **Lock verifier:** PBKDF2-SHA256 of the password with a third salt. Used to check the password quickly without unwrapping data, so a wrong password never touches the DEK.
7. Stored in `meta`: salts, iterations, verifier, `wrappedDek` (password), `wrappedDekRecovery`, creation date, attempt counter. Nothing else. The password itself, the recovery key and the DEK are never stored.

### Unlock

Password → verifier check (rate limited) → unwrap DEK → keep it in memory for the session → wipe on lock, on background for longer than the auto-lock window, and on `pagehide`.

### Security questions

Answers are normalised (lowercase, spaces and hyphens removed), hashed with PBKDF2 and a per-answer salt, and compared in constant time. They can reset **the lock** only. They never unwrap the DEK, because a guessable answer must not be able to open the data. This is the point the old Finance Manager got wrong in the other direction: it had a security question that could not open anything.

### Recovery key

The only thing that can open the data when the password is forgotten. It is shown once at setup, with a "write this down" step and a copy button, and can be regenerated later (which re-wraps the DEK and invalidates the old one).

### Honest limit, stated in the app

If the password, the security answers and the recovery key are all lost, the data cannot be decrypted. No code in this app, and no support request, can open it. The app says this at setup, in Settings, and in the recovery screen. Anything else would be a lie of the kind the spec forbids.

### Rate limiting

Failed attempts are counted in `meta` (survives reload): 5 failures start a 30-second wait, doubling to a 15-minute cap. The counter resets on a successful unlock.

### At rest

AES-256-GCM, 12-byte random nonce per write, tag verified on read. A failed tag means the record is corrupt or was tampered with: the module reports it and refuses to show that record rather than showing garbage. Keys never appear in logs, error messages, or the backup file.

## 5. Backup and restore manager

One file. Every department. Its own password.

### File

`yuglife-pro-backup-2026-12-15.ylbk` — JSON with a small clear header and one ciphertext:

```json
{
  "app": "YugLifeOS-Pro",
  "backupVersion": 1,
  "appVersion": "0.1.0",
  "build": "2026-12-15.1",
  "createdAt": "...",
  "kdf": { "name": "PBKDF2-SHA256", "iterations": 210000, "salt": "..." },
  "cipher": { "name": "AES-256-GCM", "iv": "..." },
  "modules": [{ "id": "finance", "schema": 1, "records": 412, "checksum": "..." }],
  "ciphertext": "..."
}
```

The header is readable without the password on purpose: it tells the user (and the restore screen) what is inside, how big it is, and which app version wrote it. The records themselves are inside the ciphertext.

### Create

1. Ask for a backup password (may be the app password, but it is typed again, because a backup outlives the app install).
2. Ask every module for `export()`, in a fixed order.
3. Build a canonical JSON payload (sorted keys) with `{module: {schema, records}}` plus the app settings and the vault's own records.
4. Compute a SHA-256 checksum per module and one for the whole payload.
5. Derive a key from the backup password (PBKDF2-SHA256, 210 000, fresh salt) and encrypt once with AES-256-GCM.
6. Write the file through the platform bridge (Android Downloads) or a download link (browser).
7. Show what was included: per-module record counts, file size, and a "verify by re-reading the file" step.

### Restore

1. Read the file, check the header: app name, backup version, known KDF, iteration bounds.
2. Ask for the password, decrypt. A wrong password fails the auth tag, which is reported as "wrong password or damaged file", never as success.
3. Compatibility: compare each module's `schema` with what this build understands. Newer schema than the app: refuse that module with a clear message. Older: run its `migrate`.
4. **Snapshot first:** copy the current contents of every module into `meta/restore-snapshot` (encrypted) before touching anything.
5. Restore module by module inside one IndexedDB transaction per module. If any module fails, the snapshot is restored and nothing is left half-written.
6. Verify: record counts and checksums per module against the file header, then read back a sample of records.
7. Report per module: restored, skipped, rejected, and why. The snapshot stays until the next successful backup.

### Rules

- A wrong password never writes anything.
- A damaged file never writes anything.
- A partial restore is impossible: snapshot plus per-module transaction plus rollback.
- Duplicates are impossible: records are keyed by their id; import is an upsert, with a merge or replace choice shown before anything is written.
- Large data is processed module by module, so memory stays flat.

## 6. Migration from the old apps (Phase 12)

The old data lives in localStorage keys on the same origin, and some of it is encrypted with per-tool PINs. The plan:

1. **Read-only import screen.** Lists every old key it can find, with the tool it belongs to and a record count, exactly like the old backup manifest does.
2. **One-time unlock.** The Finance Manager database (`yug_finance_v2_encrypted`) and the Vault (`yg_vault_payload`) need their old PINs once. The app asks for them in one place, unwraps, re-encrypts into the new modules, and never stores the old PIN. If a PIN is unknown, that tool's encrypted records are marked "cannot be opened" and left untouched.
3. **Map, then verify.** Each old key maps to a module and a record type. After import the screen shows old count versus new count per module.
4. **Snapshot first**, same snapshot mechanism as restore, so a bad migration is one tap away from being undone.
5. **Leave the old data in place.** Nothing is deleted from the old keys during migration. Deleting them is a separate, explicit action.
6. **Plaintext legacy copies** (`yug_finance_v2_data`, `ultimateManagerData`, `wtp_single_user_data`, `empty_diary_*`, `yugkhata-*`) import directly; where both an encrypted and a plaintext copy exist, the encrypted one wins and the screen says so.

Constraint that shapes hosting: localStorage belongs to an origin. The migration screen only sees the old data if the new app is served from the same origin and path the old one used, or if the user restores an old backup file. Both routes are supported; the app never pretends it can reach data it cannot see.

## 7. Navigation and information architecture

```
Hamburger drawer            Bottom navigation
  About Us                    Home      dashboard
  Privacy Policy              Tools     the nine departments
  Contact Us                  (centre)  quick add / YugMind AI
  Settings                    Insights  cross-department summaries
  Permissions                 More      everything else
  Backup & Restore
```

- Routes are hash-based (`#/home`, `#/tools/finance`, `#/settings/security`) so they work from `file://`, from GitHub Pages, and inside the Android asset server without server rules.
- The centre button is the only floating action: quick add (expense, note, task, duty) once those modules exist, and YugMind AI as the second item.
- Back always works: the router keeps a stack, and Android's back button maps to it.
- Every screen has a title, one primary action, and an empty state that says what to do next.

## 8. Settings structure

1. **General** — language (English, हिंदी), theme (light, dark, system), dashboard layout, default landing screen, date format, time format.
2. **Dates** — your birthday and your marriage anniversary, both optional and empty by default, each with an optional year; used only for the celebration card and its reminder.
3. **Security** — change password, security questions, recovery key, auto-lock delay, lock now, encryption details (algorithm, iterations, when the key was created).
4. **Permissions** — notification, location (foreground only), activity recognition, contacts. Each with status (allowed, not allowed, not needed), the reason in one sentence, and a button to open the system screen.
5. **Backup & Restore** — create, restore, last backup date and file details, what is included, the backup password rules.
6. **Privacy** — what stays on the device (everything), what can leave it (weather, AQI, an explicit YugMind AI request), and a per-feature switch.
7. **App information** — version, build stamp, About, Privacy Policy, Contact, credits, licences.

## 9. Design system

Tokens, not per-screen CSS. One stylesheet, versioned in the file name.

- **Colour:** white surfaces, light blue primary, soft green, purple and orange as department accents. No neon, no glow, no decorative gradients.
- **Shape:** 16 px radius for cards, 12 for inputs, 10 for chips. One soft shadow level, used sparingly.
- **Type:** system UI stack, 28/22/17/15/13/12 px scale, 1.5 line height, tabular numbers for money and hours.
- **Spacing:** 4 px grid, 16 px page gutters at 360 px, 24 px at 700 px and up.
- **Motion:** 120–160 ms on state changes only (drawer, sheet, tab). Nothing animates for decoration.
- **Layout:** one column at 360 px, two at 700 px, three at 1000 px, content capped at 1120 px.
- **Accessibility:** 44 px minimum touch targets, visible focus rings, 4.5:1 text contrast, labels on every field, `aria-current` on navigation, reduced motion respected.

Components: top bar, drawer, bottom nav, card, stat tile, list row, chip, button (primary, ghost, danger), field, select, empty state, banner, sheet, toast, progress bar.

## 10. Permissions and platform bridge

The browser can do none of these; the shell does. The core asks, the shell answers.

```js
window.YugNative = {
  available: true,
  notifications: { status(), request(), schedule(records), cancelAll() },
  location:      { status(), request(), current() },
  activity:      { status(), request(), stepsToday() },
  contacts:      { status(), request(), list() },
  files:         { save(name, text), share(name, text) },
  keystore:      { wrap(bytes), unwrap(bytes) },   // optional re-unlock
  info:          { version(), build() }
}
```

In a browser, `YugNative.available` is false and every call returns `{ ok: false, reason: "not available here" }`. Screens show "needs the Android app" rather than a broken button. Reminder scheduling reuses the shape the Lite app already ships: `{id, at, title, body, repeat, titleAfter, bodyAfter}`.

## 11. Versioning, cache and the preview

- **Build stamp:** `YYYY-MM-DD.N`, in `meta`, in a `<meta name="build">` tag, and visible on screen.
- **Versioned asset names:** `assets/app.<build>.css` and `assets/app.<build>.js`. A push publishes new names, so a browser cache can never serve an old shell. Old files are pruned periodically.
- **HTML:** short cache life, plus the visible stamp, so a stale page is obvious rather than confusing.
- **A minimal service worker, for freshness rather than offline.** GitHub Pages caches HTML for about ten minutes, so versioned file names alone cannot stop a refresh from showing an older page. `sw.js` therefore serves navigations network-first with the HTTP cache bypassed (`cache: "no-store"`) and falls back to the cached copy only when the network fails; versioned assets are cached and reused. Phase 13 replaces it with the full offline cache and a "new version ready" prompt.
- **Channels:** `main` is the preview. A release tag gets the APK.

## 12. Testing, per phase

Each phase ends with its own checks; the spec's full checklist (section 17) is distributed across them.

- **Phase 3 (design):** renders at 360, 390, 768, 1024, 1440; no horizontal scroll; tap targets ≥ 44 px; contrast checked; keyboard focus visible.
- **Phase 4 (shell):** password 6 and 16 digits accepted, 5 and 17 rejected; tools open without a second password; lock on reload; auto-lock; recovery key opens data; wrong password rate limited.
- **Phase 5–9 (departments):** every calculation has a known-answer test (EMI, overtime, budget remaining, BMI, resume fit), empty states honest, no invented data.
- **Phase 10 (backup):** round trip with every module populated; wrong password refused; truncated file refused; restore rollback proven by forcing a failure; counts verified.
- **Phase 11 (permissions):** deny each permission and confirm the app still works, with a clear message.
- **Phase 12 (migration):** old counts match new counts; unknown PIN leaves old data untouched; snapshot restores.
- **Dates and celebrations:** a birthday set to today shows the card once and only once; closing it opens the app; the next day is quiet; clearing the date removes it; the festival list matches the bundled data for a spot-checked month.
- **Phase 13 (full pass):** airplane mode run of every offline feature; slow device; large dataset; memory ceiling.

The owner's bar, in his words: no rush, as close to zero errors as possible, and check everything myself before showing it. So each phase is tested in a real browser at 360 px and at desktop width, the console is read for errors, the served files are diffed against what was written, and nothing is reported as working until it has been seen working.

## 13. Department build order (maps to the spec's phases)

| Order | Department | Why here |
|---|---|---|
| 1 | Shell: lock, settings, navigation, design system | Everything else hangs off it |
| 2 | Finance Manager | Biggest old codebase, real data to migrate |
| 3 | Vault | Needs the same unlock work as Finance |
| 4 | Smart Utilities | Small, and the dashboard wants calendar and tasks |
| 5 | WorkTime Pro | Straight port of proven calculations |
| 6 | Health & Fitness | New, no migration risk |
| 7 | Resume Builder | Self-contained, needs a good print path |
| 8 | YugPDF | Reorganise the old app first, then embed |
| 9 | YugMind AI | Needs the other modules' summaries to be useful |
| 10 | YugTools Hub | Catalogue last, so it lists what actually exists |

## 14. Open decisions carried from the audit

1. **Finance and Vault PINs** — needed once for migration. If lost, those records cannot be opened by any code.
2. **Overtime rule** — the two old rules disagree; one has to win before WorkTime Pro is built.
3. **Resume premium templates and ads** — currently a revenue path. Keep, drop, or replace.
4. **Extras** — Empty Diary, YugKhata, QR, transliterator, the shift planner, RoomLedger. Keep inside a department, keep as separate apps, or retire.

Nothing is removed until the owner answers 2, 3 and 4.

## 15. Calendar, festivals, personal dates and daily greetings

Four things belong together, and the owner asked for them explicitly. They are designed now so the calendar, the reminders and the settings schema do not need bolting on later.

### 15.1 Indian festivals and observances, offline

The Lite app already ships a curated festival calendar: `panchang.js`, carrying 214 dated entries for 2026 to 2029 with English and Hindi names, each tagged `festival`, `observance`, `purnima` or `amavasya`. Its header records the sources (drikpanchang.com festival, Purnima and Amavasya pages for New Delhi, cross-checked against timeanddate.com/india and three government holiday PDFs) and flags the four dates where the sources disagreed, keeping the panchang value and marking it `panchang-only`.

Pro reuses that file as the source of truth, verbatim, bundled with the app:

- No network call, no third-party API. The data ships inside the app and works with the radio off.
- The calendar module reads `YPANCHANG.days[ISO date]` and shows the day's entries in the app language, with the four flagged dates marked in the detail view so a disagreement is visible rather than hidden.
- The data covers 2026 to 2029. When it runs out the app says so in the calendar instead of showing an empty day, and extending it is a data task with the same source list, not a code change.
- Festival notifications keep the Lite app's behaviour: a 07:00 notification on the day, up to 180 days ahead, for entries whose kind is `festival` or `observance`. Purnima and Amavasya stay in the calendar view and do not notify.

### 15.2 Good Morning and Good Night

The Lite app already sends two daily reminders: `daily:morning` at 06:00 and `daily:night` at 21:00 (verified in `reminders.js`, lines 227-229), with their titles and bodies going through the translation function. Pro keeps both, at the same times, in the app's language:

- They are ordinary reminder records handed to the Android bridge, so they survive a reboot the same way the other reminders do.
- They can be turned off in Settings, and the time can be changed, without affecting any other reminder.
- In a browser preview they are listed as pending but cannot fire while the app is closed; the permissions screen already says so.

### 15.3 Birthday and marriage anniversary

Settings gets a **Dates** group with two optional fields: **Your birthday** and **Marriage anniversary**.

- Both start empty. Nothing personal is built into the app, for him or for anyone else: the app is for every user, and each person adds their own dates.
- A date is day and month, with the year optional (the year is only used to show the age or the number of years, never required).
- They are stored encrypted like every other record, and they are included in the unified backup.
- Either can be cleared at any time, which removes the celebration and the reminder with it.

### 15.4 The celebration card

On a saved birthday or anniversary, the first time the app is opened on that day:

1. The lock is unlocked as usual, then the celebration card appears before anything else.
2. The card names the occasion, the person it belongs to (for the anniversary) and, when the year is known, the number of years.
3. It has one close button. The app opens normally once it is closed, and it does not appear again that day.
4. The "shown" flag is stored per event per year, so a reinstall from a backup does not replay last year's card and a second open the same day stays quiet.
5. It is not a notification and needs no permission: it is a screen the app shows once.

### 15.5 Where these live in the build

| Piece | Module | Phase |
|---|---|---|
| Festival data and calendar rendering | `utilities` (calendar) | 5 |
| Daily greetings and festival notifications | Reminders + Android bridge | 11 |
| Birthday and anniversary fields | `meta` settings, Dates group | 5 (fields) / 11 (reminder) |
| Celebration card | shell, reads settings | 5 |
| Extending the festival data past 2029 | data task, same sources | after 12 |

## 16. What the code will not do

- Show sample data as if it were the user's.
- Show a success message for an action that did not happen.
- Ask for a permission it does not need.
- Send personal data anywhere without an explicit, per-request choice.
- Claim recovery it cannot perform.
- Ship a button that does nothing.
