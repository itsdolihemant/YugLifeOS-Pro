/* YugLife OS Pro — the AI's hands
   The AI only works out what he asked for. The writing is done here, in one place, with the
   same fields the tools themselves use, so an entry lands exactly where their own form would
   put it. Nothing is written until he confirms, and the last write can be undone.

   Two tools today: Finance Manager (yug_finance_v2_data) and WorkTime Pro (wtp_single_user_data).
   Both keep plain records on this phone. The Vault is never read or written. */
(function (global) {
  'use strict';

  var FIN = 'yug_finance_v2_data';
  var CAL = 'yuglife_calendar';
  var WT = 'wtp_single_user_data';

  function read(key) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function write(key, obj) {
    try { localStorage.setItem(key, JSON.stringify(obj)); return true; } catch (e) { return false; }
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
    january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };

  function dateFrom(t) {
    var m = t.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    m = t.match(/\b(\d{1,2})[-\/](\d{1,2})[-\/](20\d{2})\b/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    m = t.match(/\b(\d{1,2})\s*(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*,?\s*(20\d{2})?\b/);
    if (m) {
      var y = m[3] || String(new Date().getFullYear());
      return y + '-' + ('0' + MONTHS[m[2]]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    }
    if (/\b(aaj|today)\b/.test(t)) return todayKey();
    if (/\b(kal|yesterday)\b/.test(t)) { var d = new Date(); d.setDate(d.getDate() - 1); return todayKey(d); }
    return null;
  }

  var CATS = [
    [/grocery|groceries|kirana|rashan|rashon|sabzi|sabji|vegetable/, 'Household', 'Grocery'],
    [/milk|doodh/, 'Household', 'Milk'],
    [/food|khana|khane|lunch|dinner|restaurant|bhojan/, 'Food', 'Food'],
    [/petrol|diesel|fuel|gas|cng/, 'Fuel', 'Fuel'],
    [/medicine|dawa|dawai|medical|doctor|hospital/, 'Medicine', 'Medicine'],
    [/bill|bijli|electricity|recharge|mobile|internet|gas bill/, 'Bills', 'Bills'],
    [/shopping|kapde|clothes|shoes|market/, 'Shopping', 'Shopping'],
    [/house|ghar|gharelu|household|saman/, 'Household', 'Household']
  ];

  /* ---- what is he asking for? ---- */
  function parse(text) {
    var t = ' ' + String(text || '').toLowerCase().replace(/\s+/g, ' ') + ' ';
    if (!t.trim()) return null;

    var wantSave = /(save|add|likh|jod|jama|kharch|khar?ch|entry|dal do|daal do|record)/i.test(t);
    var isIncome = /(income|kamai|aay|salary aayi|mila|received|credited)/i.test(t) && !/(kharch|expense|spend)/i.test(t);
    var amount = null;
    /* a clock time is not an amount: "10 baje" is a time */
    var money = t.replace(/\b\d{1,2}(?::\d{2})?\s*(baje|o'clock|am|pm)\b/gi, ' ')
                   .replace(/\b\d{1,2}[:.]\d{2}\b/g, ' ')
                   .replace(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g, ' ')
                   .replace(/\b(\d{1,2})[-\/](\d{1,2})[-\/](20\d{2})\b/g, ' ');
    var am = money.match(/(?:₹|rs\.?|rupa?ye|inr)?\s*(\d{1,7}(?:[.,]\d{1,2})?)\s*(?:rupa?ye|rs\b|rupay|₹)?/i);
    if (am) amount = Number(String(am[1]).replace(',', '.'));
    if (!amount) {
      var w = money.match(/\b(\d{1,7})\b/);
      if (w) amount = Number(w[1]);
    }

    /* WorkTime: in and out times for a date */
    var inM = t.match(/\b(?:in|check in|aaya|aaya tha|pahuncha|entry)\s*(?:at|par|pe|baje)?\s*(\d{1,2})(?::(\d{2}))?/i)
           || t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(?:baje|am|pm)?\s*(?:ko\s*)?(?:in|check in|aaya|pahuncha|entry)\b/i);
    var outM = t.match(/\b(?:out|check out|gaya|nikla|exit)\s*(?:at|par|pe|baje)?\s*(\d{1,2})(?::(\d{2}))?/i)
            || t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(?:baje|am|pm)?\s*(?:ko\s*)?(?:out|check out|gaya|nikla|exit)\b/i);
    if (inM && outM) {
      var date = dateFrom(t) || todayKey();
      var h1 = Number(inM[1]), m1 = Number(inM[2] || 0), h2 = Number(outM[1]), m2 = Number(outM[2] || 0);
      if (h1 < 12 && /pm/.test(t)) h1 += 12;
      if (h2 < 12 && /pm/.test(t)) h2 += 12;
      if (h2 <= h1) h2 += 12;
      return {
        kind: 'worktime', date: date,
        in1: String(h1).padStart(2, '0') + ':' + String(m1).padStart(2, '0'),
        out1: String(h2).padStart(2, '0') + ':' + String(m2).padStart(2, '0')
      };
    }

    /* Calendar: an appointment or event on a day */
    if (/(calendar|appointment|meeting|event|milna|doctor|\u092e\u0940\u091f\u093f\u0902\u0917|\u0905\u092a\u0949\u0907\u0902\u091f\u092e\u0947\u0902\u091f)/i.test(t) &&
        /(add|save|rakh|likh|dal|daal|schedule|set|yaad|jod|\u091c\u094b\u0921\u093c|\u0938\u0947\u0935|\u0930\u0916|\u0932\u093f\u0916|\u0921\u093e\u0932)/i.test(t)) {
      /* day words first: an appointment is ahead of us, never behind */
      var cdate = dayAhead(t) || dateFrom(t) || todayKey();
      var ctext = t
        .replace(/\b(aaj|today|kal|tomorrow|parso|agle din|yesterday)\b/gi, ' ')
        .replace(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g, ' ')
        .replace(/\b(\d{1,2})[-\/](\d{1,2})[-\/](20\d{2})\b/g, ' ')
        .replace(/\b(\d{1,2})\s*(st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*,?\s*(20\d{2})?\b/gi, ' ')
        .replace(/(\u0915\u0932|\u0906\u091c|\u092a\u0930\u0938\u094b\u0902)/g, ' ')
        .replace(/\b(calendar|add|save|karo|kar|do|dal|daal|rakh|likh|schedule|set|yaad|jod|jodo)\b/gi, ' ')
        .replace(/(\u0915\u0948\u0932\u0947\u0902\u0921\u0930|\u091c\u094b\u0921\u093c\u094b|\u091c\u094b\u0921\u093c\u0947\u0902|\u091c\u094b\u0921\u093c|\u0938\u0947\u0935 \u0915\u0930\u094b|\u0938\u0947\u0935|\u0930\u0916\u094b|\u0932\u093f\u0916\u094b|\u0921\u093e\u0932\u094b|\u0915\u0930\u094b|\u0915\u0930 \u0926\u094b)/g, ' ')
        .replace(/\b(ko|par|pe|mein|me|at|on|for)\b/gi, ' ')
        .replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!ctext) ctext = 'Event';
      return { kind: 'calendar', date: cdate, text: ctext.slice(0, 120) };
    }

    /* Finance: an amount with a thing it was spent on, or income */
    if (amount && (wantSave || /grocery|kirana|rashan|sabzi|food|khana|petrol|fuel|bill|medicine|shopping|household/i.test(t))) {
      var cat = null, label = null;
      for (var i = 0; i < CATS.length; i++) {
        if (CATS[i][0].test(t)) { cat = CATS[i][1]; label = CATS[i][2]; break; }
      }
      if (!cat) { cat = isIncome ? 'Other' : 'Other'; label = 'Other'; }
      return {
        kind: 'finance',
        type: isIncome ? 'income' : 'expense',
        amount: amount,
        date: dateFrom(t) || todayKey(),
        category: cat,
        label: label,
        description: label
      };
    }
    return null;
  }

  /* ---- what he will see before anything is saved ---- */
  function rupees(n) {
    try { return '₹' + new Intl.NumberFormat('en-IN').format(Math.round(num(n))); }
    catch (e) { return '₹' + Math.round(num(n)); }
  }

  /* "kal" means tomorrow here; "parso" the day after. Nothing in a calendar add is in the past. */
  function dayAhead(t) {
    var now = new Date();
    if (/\b(parso|parson|day after tomorrow)\b/i.test(t) || /\u092a\u0930\u0938\u094b\u0902/.test(t)) { now.setDate(now.getDate() + 2); return isoDay(now); }
    if (/\b(kal|tomorrow|agle din)\b/i.test(t) || /\u0915\u0932/.test(t)) { now.setDate(now.getDate() + 1); return isoDay(now); }
    if (/\b(aaj|today)\b/i.test(t) || /\u0906\u091c/.test(t)) return todayKey();
    return null;
  }

  function isoDay(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function preview(it, hindi) {
    if (!it) return '';
    var d = it.date;
    var when = d === todayKey() ? (hindi ? 'aaj' : 'today') : d;
    if (it.kind === 'finance') {
      return hindi
        ? (it.type === 'income' ? 'Aay' : 'Kharcha') + ': ' + rupees(it.amount) + ', ' + when + ', ' + it.label + ' — save karun?'
        : (it.type === 'income' ? 'Income' : 'Expense') + ': ' + rupees(it.amount) + ', ' + when + ', ' + it.label + ' — save it?';
    }
    if (it.kind === 'calendar') {
      return hindi
        ? 'Calendar ' + when + ': ' + it.text + ' — save karun?'
        : 'Calendar ' + when + ': ' + it.text + ' — save it?';
    }
    return hindi
      ? 'Duty ' + d + ': in ' + it.in1 + ', out ' + it.out1 + ' — save karun?'
      : 'Duty ' + d + ': in ' + it.in1 + ', out ' + it.out1 + ' — save it?';
  }

  /* ---- the write itself ---- */
  function commit(it) {
    if (!it) return { ok: false, why: 'nothing to save' };
    if (it.kind === 'finance') {
      var db = read(FIN);
      if (!db) {
        db = {
          version: 2, appName: 'Yug Finance Manager 2.0',
          mm_transactions: [], accounts: ['Cash'],
          bankAccounts: [{ id: 'acc_cash', name: 'Cash', type: 'Cash', openingBalance: 0, status: 'active', note: '' }],
          lendTransactions: [], repayments: [], lendAdditions: [], borrowTransactions: [], borrowRepayments: [],
          portfolios: [], investments: [], withdrawals: [],
          household: { grocery: [], milk: [], water: [], entries: [] },
          groceryItems: [], milkRecords: [], waterRecords: [], householdExpenses: [],
          inventory: [], inventoryItems: [], goals: [], budgets: [], recurring: [], recurringItems: [], settings: {}
        };
      }
      if (!Array.isArray(db.mm_transactions)) db.mm_transactions = [];
      var id = 'tx_ai_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      var rec = {
        id: id,
        type: it.type === 'income' ? 'income' : 'expense',
        amount: Math.abs(num(it.amount)),
        description: String(it.description || it.label || 'Entry'),
        category: String(it.category || 'Other'),
        date: it.date,
        paymentMethod: 'Cash',
        source: 'yugmind'
      };
      db.mm_transactions.unshift(rec);
      if (!write(FIN, db)) return { ok: false, why: 'storage' };
      var back = read(FIN);
      var found = (back && back.mm_transactions || []).filter(function (x) { return x && x.id === id; })[0];
      return found ? { ok: true, id: id, kind: 'finance', record: found } : { ok: false, why: 'not found after save' };
    }

    if (it.kind === 'worktime') {
      var wt = read(WT);
      if (!wt || typeof wt !== 'object') wt = { profile: {}, attendance: {} };
      if (!wt.attendance || typeof wt.attendance !== 'object') wt.attendance = {};
      var before = wt.attendance[it.date] ? JSON.parse(JSON.stringify(wt.attendance[it.date])) : null;
      var prof = wt.profile || {};
      var duty = num(prof.duty) || 8;
      var lunch = num(prof.lunchDur) || 0;
      var mins = function (s) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
      var a = mins(it.in1), b = mins(it.out1);
      var worked = (a != null && b != null && b > a) ? (b - a - lunch) / 60 : 0;
      var ot = worked > duty ? Math.floor((worked - duty) / 0.5) * 0.5 : 0;
      wt.attendance[it.date] = {
        status: 'P', in1: it.in1, out1: it.out1, in2: '', out2: '', lunch: lunch > 0, ot: ot
      };
      if (!write(WT, wt)) return { ok: false, why: 'storage' };
      var back2 = read(WT);
      var rec2 = back2 && back2.attendance && back2.attendance[it.date];
      return rec2 ? { ok: true, id: it.date, kind: 'worktime', record: rec2, before: before } : { ok: false, why: 'not found after save' };
    }
    if (it.kind === 'calendar') {
      var cal = read(CAL);
      if (!Array.isArray(cal)) cal = [];
      var cid = 'ev_ai_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      cal.push({ id: cid, date: it.date, text: String(it.text || 'Event').slice(0, 120) });
      if (!write(CAL, cal)) return { ok: false, why: 'storage' };
      var back3 = read(CAL);
      var found3 = (Array.isArray(back3) ? back3 : []).filter(function (x) { return x && x.id === cid; })[0];
      return found3 ? { ok: true, id: cid, kind: 'calendar', record: found3 } : { ok: false, why: 'not found after save' };
    }
    return { ok: false, why: 'unknown' };
  }

  /* ---- taking it back ---- */
  function undo(it, result) {
    if (!it || !result || !result.ok) return { ok: false };
    if (it.kind === 'finance') {
      var db = read(FIN);
      if (!db || !Array.isArray(db.mm_transactions)) return { ok: false };
      var n = db.mm_transactions.length;
      db.mm_transactions = db.mm_transactions.filter(function (x) { return !x || x.id !== result.id; });
      if (db.mm_transactions.length === n) return { ok: false };
      return write(FIN, db) ? { ok: true } : { ok: false };
    }
    if (it.kind === 'calendar') {
      var cal2 = read(CAL);
      if (!Array.isArray(cal2)) return { ok: false };
      var n2 = cal2.length;
      cal2 = cal2.filter(function (x) { return !x || x.id !== result.id; });
      if (cal2.length === n2) return { ok: false };
      return write(CAL, cal2) ? { ok: true } : { ok: false };
    }
    if (it.kind === 'worktime') {
      var wt = read(WT);
      if (!wt || !wt.attendance) return { ok: false };
      if (result.before) wt.attendance[it.date] = result.before;
      else delete wt.attendance[it.date];
      return write(WT, wt) ? { ok: true } : { ok: false };
    }
    return { ok: false };
  }

  global.YugWriter = { parse: parse, preview: preview, commit: commit, undo: undo, rupees: rupees, todayKey: todayKey };
})(typeof window !== 'undefined' ? window : globalThis);
