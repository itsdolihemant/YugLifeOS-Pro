/* YugLife OS Pro — core
   Build 2026-12-15.5

   Crypto, storage, lock and settings. No DOM in this file, so it can be tested in node.
   See docs/architecture.md for why each piece looks the way it does. */

(function (global) {
  'use strict';

  var VERSION = '0.1.0';
  var DB_NAME = 'yuglife-pro';
  var DB_VERSION = 1;
  var ITERS = 210000;
  var PIN_MIN = 6;
  var PIN_MAX = 16;
  var CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  var RECOVERY_GROUPS = 8;
  var RECOVERY_GROUP_LEN = 4;

  var STORES = ['meta', 'finance', 'health', 'vault', 'utilities', 'resume', 'worktime', 'yugpdf', 'yugmind', 'hub'];

  /* ---------------- small utils ---------------- */
  var te = new TextEncoder();
  var td = new TextDecoder();

  function randomBytes(n) {
    var u = new Uint8Array(n);
    crypto.getRandomValues(u);
    return u;
  }

  function b64e(bytes) {
    var u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var s = '';
    for (var i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
    return btoa(s);
  }

  function b64d(str) {
    var s = atob(String(str || ''));
    var u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }

  function equal(a, b) {
    a = String(a || ''); b = String(b || '');
    if (a.length !== b.length) return false;
    var out = 0;
    for (var i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return out === 0;
  }

  function nowISO() { return new Date().toISOString(); }

  function normAnswer(v) {
    return String(v == null ? '' : v).toLowerCase().replace(/[\s\-\u2010-\u2015_.]/g, '');
  }

  function validPin(pin) {
    return typeof pin === 'string' && /^[0-9]+$/.test(pin) && pin.length >= PIN_MIN && pin.length <= PIN_MAX;
  }

  /* ---------------- crypto ---------------- */
  async function kekFromPin(pin, saltB64, iters) {
    var material = await crypto.subtle.importKey('raw', te.encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64d(saltB64), iterations: iters || ITERS, hash: 'SHA-256' },
      material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
  }

  async function hashSecret(secret, saltB64, iters) {
    var material = await crypto.subtle.importKey('raw', te.encode(String(secret)), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: b64d(saltB64), iterations: iters || ITERS, hash: 'SHA-256' },
      material, 256
    );
    return b64e(new Uint8Array(bits));
  }

  async function encryptBytes(key, bytes) {
    var iv = randomBytes(12);
    var ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, bytes);
    return { iv: b64e(iv), ct: b64e(new Uint8Array(ct)) };
  }

  async function decryptBytes(key, packed) {
    var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(packed.iv) }, key, b64d(packed.ct));
    return new Uint8Array(pt);
  }

  async function importRawKey(raw) {
    return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }

  /* ---------------- recovery code ---------------- */
  function newRecoveryCode() {
    var bytes = randomBytes(20); // 160 bits
    var out = '', bits = 0, acc = 0;
    for (var i = 0; i < bytes.length; i++) {
      acc = (acc << 8) | bytes[i];
      bits += 8;
      while (bits >= 5) {
        bits -= 5;
        out += CROCKFORD[(acc >> bits) & 31];
      }
    }
    if (bits > 0) out += CROCKFORD[(acc << (5 - bits)) & 31];
    var groups = [];
    for (var g = 0; g < RECOVERY_GROUPS; g++) groups.push(out.slice(g * RECOVERY_GROUP_LEN, (g + 1) * RECOVERY_GROUP_LEN));
    return groups.join('-');
  }

  function normRecovery(code) {
    var s = String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    s = s.replace(/[IL]/g, '1').replace(/O/g, '0');
    return s;
  }

  /* ---------------- storage ---------------- */
  function idbAdapter() {
    var dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (resolve, reject) {
        var req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function () {
          var db = req.result;
          STORES.forEach(function (s) {
            if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
          });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
      return dbp;
    }
    function tx(store, mode) {
      return open().then(function (db) { return db.transaction(store, mode || 'readonly').objectStore(store); });
    }
    function wrap(req) {
      return new Promise(function (res, rej) {
        req.onsuccess = function () { res(req.result); };
        req.onerror = function () { rej(req.error); };
      });
    }
    return {
      open: open,
      get: function (store, id) { return tx(store).then(function (os) { return wrap(os.get(id)); }); },
      put: function (store, obj) { return tx(store, 'readwrite').then(function (os) { return wrap(os.put(obj)); }); },
      del: function (store, id) { return tx(store, 'readwrite').then(function (os) { return wrap(os.delete(id)); }); },
      all: function (store) { return tx(store).then(function (os) { return wrap(os.getAll()); }); },
      count: function (store) { return tx(store).then(function (os) { return wrap(os.count()); }); },
      clear: function (store) { return tx(store, 'readwrite').then(function (os) { return wrap(os.clear()); }); }
    };
  }

  var adapter = null;
  function useAdapter(a) { adapter = a; }
  function db() { if (!adapter) adapter = idbAdapter(); return adapter; }
  function ready() { return db().open(); }

  /* meta records that must be readable before unlock (the lock record) are stored as-is */
  function getRaw(store, id) { return db().get(store, id); }
  function putRaw(store, obj) { return db().put(store, obj); }
  function delRaw(store, id) { return db().del(store, id); }

  /* ---------------- lock ---------------- */
  var LOCK_ID = 'lock';
  var state = { dek: null, key: null, unlocked: false, lockedAt: 0 };

  function lockRecord() { return getRaw('meta', LOCK_ID); }

  async function hasLock() { var r = await lockRecord(); return !!(r && r.wrapped); }

  function attemptsInfo(rec) {
    var now = Date.now();
    var a = (rec && rec.attempts) || { count: 0, until: 0 };
    return { count: a.count || 0, waitMs: Math.max(0, (a.until || 0) - now), until: a.until || 0 };
  }

  async function noteFailure() {
    var rec = await lockRecord();
    if (!rec) return { waitMs: 0, count: 0 };
    var a = rec.attempts || { count: 0, until: 0 };
    a.count = (a.count || 0) + 1;
    if (a.count >= 5) {
      var penalty = Math.min(15 * 60 * 1000, 30000 * Math.pow(2, a.count - 5));
      a.until = Date.now() + penalty;
    }
    rec.attempts = a;
    await putRaw('meta', rec);
    return { waitMs: Math.max(0, a.until - Date.now()), count: a.count };
  }

  async function clearFailures() {
    var rec = await lockRecord();
    if (!rec) return;
    rec.attempts = { count: 0, until: 0 };
    await putRaw('meta', rec);
  }

  async function setup(opts) {
    var pin = String(opts.pin || '');
    if (!validPin(pin)) throw new Error('Password must be 6 to 16 digits.');
    if (pin !== String(opts.pin2 || pin)) throw new Error('The two passwords do not match.');

    var dek = randomBytes(32);
    var pwSalt = b64e(randomBytes(16));
    var kek = await kekFromPin(pin, pwSalt, ITERS);
    var wrapped = await encryptBytes(kek, dek);

    var verSalt = b64e(randomBytes(16));
    var verifier = await hashSecret(pin, verSalt, ITERS);

    var recCode = newRecoveryCode();
    var recSalt = b64e(randomBytes(16));
    var recKek = await kekFromPin(normRecovery(recCode), recSalt, ITERS);
    var wrappedRec = await encryptBytes(recKek, dek);

    var q = null;
    if (opts.answer && normAnswer(opts.answer)) {
      var qSalt = b64e(randomBytes(16));
      q = {
        i: Number(opts.question || 0),
        salt: qSalt,
        hash: await hashSecret(normAnswer(opts.answer), qSalt, ITERS)
      };
    }

    var rec = {
      id: LOCK_ID,
      v: 1,
      iters: ITERS,
      pwSalt: pwSalt,
      verifier: verSalt + ':' + verifier,
      wrapped: wrapped,
      recovery: { salt: recSalt, wrapped: wrappedRec, shown: false },
      question: q,
      attempts: { count: 0, until: 0 },
      createdAt: nowISO(),
      changedAt: nowISO()
    };
    await putRaw('meta', rec);
    state.dek = dek;
    state.key = await importRawKey(dek);
    state.unlocked = true;
    return { recoveryCode: recCode };
  }

  async function unlock(pin) {
    var rec = await lockRecord();
    if (!rec || !rec.wrapped) throw new Error('No password is set on this device.');
    var info = attemptsInfo(rec);
    if (info.waitMs > 0) throw new Error('Too many attempts. Try again in ' + Math.ceil(info.waitMs / 1000) + ' seconds.');

    var vp = String(rec.verifier || '').split(':');
    var hash = await hashSecret(String(pin || ''), vp[0], rec.iters || ITERS);
    if (!equal(hash, vp[1])) {
      var fail = await noteFailure();
      if (fail.waitMs > 0) throw new Error('Wrong password. Too many attempts, wait ' + Math.ceil(fail.waitMs / 1000) + ' seconds.');
      throw new Error('Wrong password.');
    }

    var kek = await kekFromPin(String(pin), rec.pwSalt, rec.iters || ITERS);
    var dek;
    try {
      dek = await decryptBytes(kek, rec.wrapped);
    } catch (e) {
      throw new Error('The saved data could not be opened. It may be damaged.');
    }
    await clearFailures();
    state.dek = dek;
    state.key = await importRawKey(dek);
    state.unlocked = true;
    state.lockedAt = 0;
    return true;
  }

  async function unlockWithRecovery(code) {
    var rec = await lockRecord();
    if (!rec || !rec.recovery) throw new Error('This device has no recovery key.');
    var norm = normRecovery(code);
    if (norm.length !== RECOVERY_GROUPS * RECOVERY_GROUP_LEN) throw new Error('That recovery key is not complete.');
    var kek = await kekFromPin(norm, rec.recovery.salt, rec.iters || ITERS);
    var dek;
    try {
      dek = await decryptBytes(kek, rec.recovery.wrapped);
    } catch (e) {
      throw new Error('That recovery key does not match this device.');
    }
    state.dek = dek;
    state.key = await importRawKey(dek);
    state.unlocked = true;
    return true;
  }

  async function changePin(oldPin, newPin) {
    var rec = await lockRecord();
    if (!rec) throw new Error('No password is set on this device.');
    var vp = String(rec.verifier || '').split(':');
    var hash = await hashSecret(String(oldPin || ''), vp[0], rec.iters || ITERS);
    if (!equal(hash, vp[1])) throw new Error('That is not the current password.');
    if (!validPin(String(newPin || ''))) throw new Error('Password must be 6 to 16 digits.');

    var kekOld = await kekFromPin(String(oldPin), rec.pwSalt, rec.iters || ITERS);
    var dek = await decryptBytes(kekOld, rec.wrapped);

    var pwSalt = b64e(randomBytes(16));
    var kekNew = await kekFromPin(String(newPin), pwSalt, rec.iters || ITERS);
    var wrapped = await encryptBytes(kekNew, dek);
    var verSalt = b64e(randomBytes(16));

    rec.pwSalt = pwSalt;
    rec.wrapped = wrapped;
    rec.verifier = verSalt + ':' + (await hashSecret(String(newPin), verSalt, rec.iters || ITERS));
    rec.changedAt = nowISO();
    await putRaw('meta', rec);
    state.dek = dek;
    state.key = await importRawKey(dek);
    return true;
  }

  async function rewrapForNewPin(newPin) {
    /* used after a successful recovery-key unlock: keeps the same data key */
    if (!state.dek) throw new Error('Unlock with the recovery key first.');
    if (!validPin(String(newPin || ''))) throw new Error('Password must be 6 to 16 digits.');
    var rec = await lockRecord();
    var pwSalt = b64e(randomBytes(16));
    var kek = await kekFromPin(String(newPin), pwSalt, rec.iters || ITERS);
    var verSalt = b64e(randomBytes(16));
    rec.pwSalt = pwSalt;
    rec.wrapped = await encryptBytes(kek, state.dek);
    rec.verifier = verSalt + ':' + (await hashSecret(String(newPin), verSalt, rec.iters || ITERS));
    rec.attempts = { count: 0, until: 0 };
    rec.changedAt = nowISO();
    await putRaw('meta', rec);
    return true;
  }

  async function setQuestion(qIndex, answer) {
    var rec = await lockRecord();
    if (!rec) throw new Error('No password is set on this device.');
    if (!normAnswer(answer)) throw new Error('The answer cannot be empty.');
    var salt = b64e(randomBytes(16));
    rec.question = { i: Number(qIndex || 0), salt: salt, hash: await hashSecret(normAnswer(answer), salt, rec.iters || ITERS) };
    rec.changedAt = nowISO();
    await putRaw('meta', rec);
    return true;
  }

  async function verifyAnswer(answer) {
    var rec = await lockRecord();
    if (!rec || !rec.question) return false;
    var hash = await hashSecret(normAnswer(answer), rec.question.salt, rec.iters || ITERS);
    return equal(hash, rec.question.hash);
  }

  async function questionOf() {
    var rec = await lockRecord();
    if (!rec || !rec.question) return null;
    return { index: rec.question.i };
  }

  async function regenerateRecovery() {
    if (!state.dek) throw new Error('Unlock first.');
    var rec = await lockRecord();
    var code = newRecoveryCode();
    var salt = b64e(randomBytes(16));
    var kek = await kekFromPin(normRecovery(code), salt, ITERS);
    rec.recovery = { salt: salt, wrapped: await encryptBytes(kek, state.dek), shown: false };
    await putRaw('meta', rec);
    return code;
  }

  function lockNow() {
    state.dek = null;
    state.key = null;
    state.unlocked = false;
    state.lockedAt = Date.now();
  }

  async function eraseEverything() {
    for (var i = 0; i < STORES.length; i++) await db().clear(STORES[i]);
    lockNow();
    return true;
  }

  /* The Vault tool's key. HKDF over the app's data key, so the Vault's records open
     on the same password as the app, the app's data key never leaves this file, and
     changing the password re-wraps only the data key: Vault records are never
     re-encrypted. */
  async function vaultKeyHex() {
    if (!state.dek) throw new Error('Locked.');
    var base = await crypto.subtle.importKey('raw', state.dek, { name: 'HKDF' }, false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new Uint8Array(0),
      info: te.encode('yg-vault-key-v1')
    }, base, 256);
    var b = new Uint8Array(bits), out = '';
    for (var i = 0; i < b.length; i++) out += ('0' + b[i].toString(16)).slice(-2);
    return out;
  }

  /* The Vault's key comes from the app's data key. These two do the same for the
     phone's fingerprint: sealForBio hands the data key out for the phone to seal
     behind the fingerprint, and unlockWithDek takes it back on a good touch. The
     password stays a complete route in: if the sealed key is gone or refused,
     nothing here is called and the password card opens the app as before. */
  async function sealForBio() {
    if (!state.dek) return null;
    var b = new Uint8Array(state.dek), out = '';
    for (var i = 0; i < b.length; i++) out += ('0' + b[i].toString(16)).slice(-2);
    return out;
  }

  async function unlockWithDek(hex) {
    var h = String(hex || '').trim();
    if (h.length < 64 || h.length % 2 !== 0 || /[^0-9a-f]/i.test(h)) throw new Error('That key is not usable.');
    var raw = new Uint8Array(h.length / 2);
    for (var i = 0; i < raw.length; i++) raw[i] = parseInt(h.substr(i * 2, 2), 16);
    state.dek = raw;
    state.key = await importRawKey(raw);
    state.unlocked = true;
    state.lockedAt = 0;
    return true;
  }

  /* ---------------- encrypted records ---------------- */
  function requireKey() {
    if (!state.key) throw new Error('Locked.');
    return state.key;
  }

  async function put(store, id, type, payload) {
    var key = requireKey();
    var existing = await db().get(store, id);
    var packed = await encryptBytes(key, te.encode(JSON.stringify(payload)));
    var rec = {
      id: id,
      module: store,
      type: type,
      schema: 1,
      createdAt: existing && existing.createdAt ? existing.createdAt : nowISO(),
      updatedAt: nowISO(),
      iv: packed.iv,
      ct: packed.ct
    };
    await db().put(store, rec);
    return rec;
  }

  async function get(store, id) {
    var key = requireKey();
    var rec = await db().get(store, id);
    if (!rec) return null;
    var bytes = await decryptBytes(key, rec);
    return { id: rec.id, type: rec.type, schema: rec.schema, createdAt: rec.createdAt, updatedAt: rec.updatedAt, data: JSON.parse(td.decode(bytes)) };
  }

  async function all(store) {
    var key = requireKey();
    var rows = await db().all(store);
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r || !r.ct) continue;
      try {
        var bytes = await decryptBytes(key, r);
        out.push({ id: r.id, type: r.type, createdAt: r.createdAt, updatedAt: r.updatedAt, data: JSON.parse(td.decode(bytes)) });
      } catch (e) {
        /* a record that fails its tag is reported, never shown as data */
        out.push({ id: r.id, type: r.type, corrupt: true });
      }
    }
    return out;
  }

  function remove(store, id) { return db().del(store, id); }
  function count(store) { return db().count(store); }

  /* ---------------- settings ---------------- */
  var SETTINGS_ID = 'app';
  var DEFAULT_SETTINGS = {
    name: '',
    currency: 'INR',
    theme: 'light',
    lang: 'en',
    autolockMin: 5,
    dateFmt: 'dmy',
    timeFmt: '24h'
  };

  async function loadSettings() {
    try {
      var rec = await get('meta', SETTINGS_ID);
      return Object.assign({}, DEFAULT_SETTINGS, (rec && rec.data) || {});
    } catch (e) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  function saveSettings(s) {
    var clean = Object.assign({}, DEFAULT_SETTINGS, s || {});
    return put('meta', SETTINGS_ID, 'settings', clean).then(function () { return clean; });
  }

  /* ---------------- modules ---------------- */
  var MODULES = [
    { id: 'finance', title: 'Finance Manager', accent: 'blue', status: 'next', phase: 5, note: 'Income, expenses, budgets, goals, lend and borrow, household.' },
    { id: 'health', title: 'Health & Fitness', accent: 'green', status: 'planned', phase: 6, note: 'Weight, water, food, workouts, sleep and reminders.' },
    { id: 'vault', title: 'Vault', accent: 'purple', status: 'planned', phase: 5, note: 'Passwords, secure notes, Wi-Fi, licences, IDs.' },
    { id: 'utilities', title: 'Smart Utilities', accent: 'orange', status: 'planned', phase: 5, note: 'Calculator, calendar, contacts, notes.' },
    { id: 'notes', title: 'Notes', accent: 'purple', status: 'next', phase: 5, note: 'His Empty Diary, running as it is.' },
    { id: 'calculator', title: 'Calculator', accent: 'orange', status: 'next', phase: 5, note: 'His old Yug Calculator, running as it is.' },
    { id: 'resume', title: 'Resume Builder', accent: 'blue', status: 'planned', phase: 5, note: 'Templates, live preview, print to PDF.' },
    { id: 'worktime', title: 'WorkTime Pro', accent: 'green', status: 'planned', phase: 5, note: 'Attendance, overtime, leave, salary slip.' },
    { id: 'yugpdf', title: 'YugPDF', accent: 'orange', status: 'planned', phase: 7, note: 'Merge, split, compress, convert, edit.' },
    { id: 'yugmind', title: 'YugMind AI', accent: 'purple', status: 'planned', phase: 8, note: 'Answers from your own data, first without internet.' },
    { id: 'hub', title: 'YugTools Hub', accent: 'blue', status: 'planned', phase: 9, note: 'Every YugTools tool in one catalogue.' }
  ];

  async function summary() {
    var out = { modules: [] };
    for (var i = 0; i < MODULES.length; i++) {
      var m = MODULES[i];
      var n = 0;
      if (state.unlocked) {
        try { n = await count(m.id); } catch (e) { n = 0; }
      }
      out.modules.push({ id: m.id, status: m.status, phase: m.phase, records: n });
    }
    return out;
  }

  var Core = {
    VERSION: VERSION,
    DB_NAME: DB_NAME,
    STORES: STORES,
    ITERS: ITERS,
    PIN_MIN: PIN_MIN,
    PIN_MAX: PIN_MAX,
    util: { b64e: b64e, b64d: b64d, randomBytes: randomBytes, equal: equal, normAnswer: normAnswer, normRecovery: normRecovery, validPin: validPin, nowISO: nowISO },
    crypto: { kekFromPin: kekFromPin, hashSecret: hashSecret, encryptBytes: encryptBytes, decryptBytes: decryptBytes, importRawKey: importRawKey },
    store: { useAdapter: useAdapter, ready: ready, getRaw: getRaw, putRaw: putRaw, delRaw: delRaw, put: put, get: get, all: all, remove: remove, count: count },
    lock: {
      state: state,
      hasLock: hasLock,
      setup: setup,
      unlock: unlock,
      unlockWithRecovery: unlockWithRecovery,
      changePin: changePin,
      rewrapForNewPin: rewrapForNewPin,
      verifyAnswer: verifyAnswer,
      setQuestion: setQuestion,
      questionOf: questionOf,
      regenerateRecovery: regenerateRecovery, sealForBio: sealForBio, unlockWithDek: unlockWithDek,
      lockNow: lockNow,
      vaultKeyHex: vaultKeyHex,
      eraseEverything: eraseEverything,
      attempts: async function () { return attemptsInfo(await lockRecord()); },
      isUnlocked: function () { return state.unlocked; }
    },
    settings: { defaults: DEFAULT_SETTINGS, load: loadSettings, save: saveSettings },
    modules: MODULES,
    summary: summary
  };

  global.YugCore = Core;
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
})(typeof window !== 'undefined' ? window : globalThis);
