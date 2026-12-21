/* YugLife OS Pro — YugMind's hands and eyes
   Build 2026-12-21.

   The AI only works out what he asked for. The writing is done here, in one place, with the
   same fields the tools themselves use, so an entry lands exactly where their own form would
   put it. Nothing is written until he confirms, and the last write can be undone.

   Tools it writes: Finance Manager (yug_finance_v2_data), WorkTime Pro (wtp_single_user_data),
   Calendar and reminders (yuglife_calendar), YugNotes (empty_diary_entries),
   YugContacts (yuglife_contacts), Tasks (the app's encrypted store, through the app frame),
   and the Vault (queued for the Vault page itself, which owns the key - the chat page never
   holds it and never reads it).

   It also reads back: day and month overviews for money and duty, and plain lookups in notes,
   contacts, calendar and tasks, so a later question is answered from what was entered.
*/
(function (global) {
  'use strict';

  var FIN = 'yug_finance_v2_data';
  var CAL = 'yuglife_calendar';
  var WT = 'wtp_single_user_data';
  var NOTES = 'empty_diary_entries';
  var CONTACTS = 'yuglife_contacts';
  var VAULTQ = 'ylp_vault_pending';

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
  function isoDay(d) { return todayKey(d); }
  function uid(p) { return (p || 'ai') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- the app frame ----------
     The encrypted store and the Vault live in the app frame, not in this page.
     A question and its answer travel by postMessage; nothing here can open them itself. */
  var seq = 0, waits = {};
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('message', function (e) {
      var d = e && e.data || {};
      if (d && d.reqId && waits[d.reqId]) {
        var f = waits[d.reqId];
        delete waits[d.reqId];
        f(d);
      }
    });
  }
  function ask(msg, ms) {
    return new Promise(function (res) {
      var id = ++seq;
      msg.reqId = id;
      waits[id] = res;
      try { (window.parent || window).postMessage(msg, '*'); }
      catch (e) { delete waits[id]; return res({ yg: 'err' }); }
      setTimeout(function () {
        if (waits[id]) { delete waits[id]; res({ yg: 'timeout' }); }
      }, ms || 5000);
    });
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

  /* "kal" means tomorrow here; "parso" the day after. Nothing in a calendar add is in the past. */
  function dayAhead(t) {
    var now = new Date();
    if (/\b(parso|parson|day after tomorrow)\b/i.test(t) || /\u092a\u0930\u0938\u094b\u0902/.test(t)) { now.setDate(now.getDate() + 2); return isoDay(now); }
    if (/\b(kal|tomorrow|agle din)\b/i.test(t) || /\u0915\u0932/.test(t)) { now.setDate(now.getDate() + 1); return isoDay(now); }
    if (/\b(aaj|today)\b/i.test(t) || /\u0906\u091c/.test(t)) return todayKey();
    return null;
  }

  function timeFrom(t) {
    var m = t.match(/\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/i);
    if (m) {
      var h = Number(m[1]), mi = Number(m[2]);
      if (/pm/i.test(m[3] || '') && h < 12) h += 12;
      if (/am/i.test(m[3] || '') && h === 12) h = 0;
      if (h < 24 && mi < 60) return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
    }
    m = t.match(/\b(\d{1,2})\s*(baje|o'?clock|am|pm)\b/i);
    if (m) {
      var h2 = Number(m[1]);
      if (/pm/i.test(m[2] || '') && h2 < 12) h2 += 12;
      if (h2 < 24) return String(h2).padStart(2, '0') + ':00';
    }
    return null;
  }

  function phoneOf(t) {
    var m = String(t).match(/(\+?\d[\d\s\-]{8,14}\d)/);
    if (!m) return null;
    var d = m[1].replace(/[^\d+]/g, '');
    return d.length >= 10 ? d : null;
  }

  function amountOf(t) {
    var money = String(t).replace(/\b\d{1,2}(?::\d{2})?\s*(baje|o'clock|am|pm)\b/gi, ' ')
      .replace(/\b\d{1,2}[:.]\d{2}\b/g, ' ')
      .replace(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g, ' ')
      .replace(/\b(\d{1,2})[-\/](\d{1,2})[-\/](20\d{2})\b/g, ' ')
      .replace(/(\+?\d[\d\s\-]{8,14}\d)/g, ' ');
    var am = money.match(/(?:₹|rs\.?|rupa?ye|inr)?\s*(\d{1,7}(?:[.,]\d{1,2})?)\s*(?:rupa?ye|rs\b|rupay|₹)?/i);
    if (am) return Number(String(am[1]).replace(',', '.'));
    var w = money.match(/\b(\d{1,7})\b/);
    return w ? Number(w[1]) : null;
  }

  function clean(t) {
    return String(t || '')
      .replace(/\b(please|plz|karo|kar do|kar|do|save|add|likh|likho|likh lo|lo|jod|jodo|dal|daal|rakh|rakho|banao|bana do|record)\b/gi, ' ')
      .replace(/\b(aaj|today|kal|tomorrow|parso|yesterday|is mahine|this month|pichle mahine|last month)\b/gi, ' ')
      .replace(/\b(mera|meri|mere|my|for me|mujhe|mujhko|yaad|dila|dilao|remind|reminder|task|todo|to do|kaam|note|diary|contact|number|phone|password|pin|vault)\b/gi, ' ')
      .replace(/[.,!?]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  var CATS = [
    [/grocery|groceries|kirana|rashan|rashon|sabzi|sabji|vegetable/, 'Household', 'Grocery'],
    [/milk|doodh/, 'Household', 'Milk'],
    [/food|khana|khane|lunch|dinner|restaurant|bhojan|chai|tea|coffee/, 'Food', 'Food'],
    [/petrol|diesel|fuel|gas|cng|auto|rickshaw|cab|taxi|bus|train/, 'Fuel', 'Travel'],
    [/medicine|dawa|dawai|medical|doctor|hospital/, 'Medicine', 'Medicine'],
    [/bill|bijli|electricity|recharge|mobile|internet|gas bill/, 'Bills', 'Bills'],
    [/shopping|kapde|clothes|shoes|market/, 'Shopping', 'Shopping'],
    [/house|ghar|gharelu|household|saman/, 'Household', 'Household'],
    [/rent|kiraya/, 'Household', 'Rent'],
    [/school|fees|fee|tuition/, 'Education', 'Fees']
  ];

  /* ---- what is he asking for? ---- */
  function parse(text) {
    var raw = String(text || '');
    var t = ' ' + raw.toLowerCase().replace(/\s+/g, ' ') + ' ';
    if (!t.trim()) return null;

    var wantSave = /(save|add|likh|jod|jama|kharch|khar?ch|entry|dal do|daal do|record|rakh|banao|bana do)/i.test(t);

    /* Vault: a password or a private note he wants kept locked. Handled by the Vault itself. */
    if (/(password|pasword|pwd|\bpin\b)/i.test(t) && /(save|rakh|store|likh|add|jama|dal)/i.test(t)) {
      var SITES = ['gmail', 'google', 'facebook', 'instagram', 'whatsapp', 'amazon', 'flipkart', 'paytm',
        'phonepe', 'sbi', 'hdfc', 'icici', 'netflix', 'telegram', 'twitter', 'linkedin', 'github',
        'irctc', 'upi', 'bank', 'email', 'youtube', 'snapchat'];
      var toks = String(raw).split(/[\s,;]+/).filter(function (x) { return x && x.length > 1; });
      var site = '', secret = '', user = '';
      for (var vi = 0; vi < toks.length; vi++) {
        var tk = toks[vi];
        var lowTk = tk.toLowerCase().replace(/[^a-z0-9.@_-]/g, '');
        if (!site && (SITES.indexOf(lowTk) >= 0 || /^[a-z0-9-]+\.[a-z]{2,}$/i.test(tk))) site = tk.replace(/[^A-Za-z0-9.@_-]/g, '');
        var looksEmail = /@/.test(tk) && /\.[a-z]{2,}$/i.test(tk);
        if (!user && looksEmail && tk !== site) user = tk;
        else if (!secret && /[A-Za-z]/.test(tk) && /[0-9]/.test(tk) && tk !== site) secret = tk;
      }
      if (!secret) {
        var after = String(raw).match(/(?:password|pasword|pwd|pin)\s*(?:is|hai|:|=)\s*([^\s,;]+)/i);
        if (after && /[0-9]/.test(after[1])) secret = after[1];
      }
      return { kind: 'vault', site: site, user: user, password: secret, note: '' };
    }

    /* Reminder: a time, and a thing to be reminded of */
    if (/(remind|reminder|yaad dila|yaad dilao|alarm)/i.test(t)) {
      var rt = timeFrom(t);
      var rdate = dayAhead(t) || dateFrom(t) || todayKey();
      var rtext = clean(raw.replace(/\b(remind|reminder|yaad|dila|dilao|alarm|me|mujhe|to)\b/gi, ' '));
      if (rtext) return { kind: 'reminder', date: rdate, time: rt || '09:00', text: rtext.slice(0, 100) };
    }

    /* Task: a thing to do, with an optional day */
    if (/\b(task|todo|to do|kaam)\b/i.test(t) && /(add|save|banao|bana do|likh|jod|dal|rakh)/i.test(t)) {
      var tdate = dayAhead(t) || dateFrom(t) || '';
      var ttext = clean(raw);
      if (ttext) return { kind: 'task', title: ttext.slice(0, 100), due: tdate };
    }

    /* Contact: a name and a number */
    var phone = phoneOf(raw);
    if (phone && /(contact|number|phone|save|add|rakh|jod|dal)/i.test(t)) {
      var name = raw.replace(/(\+?\d[\d\s\-]{8,14}\d)/g, ' ')
        .replace(/\b(contact|number|phone|save|add|rakh|jod|dal|ka|ki|ke|is|hai|karo|kar|do|naam)\b/gi, ' ')
        .replace(/[.,!?]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (name.length >= 2) return { kind: 'contact', name: name.slice(0, 40), phone: phone };
    }

    /* Note: something to keep in the diary */
    if (/(note|diary|likh lo|likhlo|yaad rakh lo)/i.test(t) && /(save|add|likh|rakh|banao|dal)/i.test(t)) {
      var ntext = clean(raw);
      if (ntext.length >= 2) {
        var cut = ntext.length > 60 ? ntext.slice(0, 60) : ntext;
        return { kind: 'note', title: cut.slice(0, 40), content: ntext.slice(0, 800) };
      }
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
      var cdate = dayAhead(t) || dateFrom(t) || todayKey();
      var ctime = timeFrom(t);
      var ctext = clean(raw);
      if (!ctext) ctext = 'Event';
      return { kind: 'calendar', date: cdate, time: ctime || '', text: ctext.slice(0, 120) };
    }

    /* Finance: an amount with a thing it was spent on, or income */
    var amount = amountOf(raw);
    var isIncome = /(income|kamai|aay|salary aayi|mila|received|credited|tankhwah)/i.test(t) && !/(kharch|expense|spend|kharcha)/i.test(t);
    if (amount && (wantSave || /grocery|kirana|rashan|sabzi|food|khana|petrol|fuel|bill|medicine|shopping|household|chai|auto|cab|rent|fees/i.test(t))) {
      var cat = null, label = null;
      for (var i = 0; i < CATS.length; i++) {
        if (CATS[i][0].test(t)) { cat = CATS[i][1]; label = CATS[i][2]; break; }
      }
      if (!cat) { cat = 'Other'; label = 'Other'; }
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

  function rupees(n) {
    try { return '₹' + new Intl.NumberFormat('en-IN').format(Math.round(num(n))); }
    catch (e) { return '₹' + Math.round(num(n)); }
  }

  /* ---- what he will see before anything is saved ---- */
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
        ? 'Calendar ' + when + (it.time ? ' ' + it.time : '') + ': ' + it.text + ' — save karun?'
        : 'Calendar ' + when + (it.time ? ' ' + it.time : '') + ': ' + it.text + ' — save it?';
    }
    if (it.kind === 'reminder') {
      return hindi
        ? 'Reminder ' + it.date + ' ' + it.time + ': ' + it.text + ' — save karun?'
        : 'Reminder ' + it.date + ' ' + it.time + ': ' + it.text + ' — save it?';
    }
    if (it.kind === 'task') {
      return hindi
        ? 'Kaam: ' + it.title + (it.due ? ' (' + it.due + ')' : '') + ' — save karun?'
        : 'Task: ' + it.title + (it.due ? ' (' + it.due + ')' : '') + ' — save it?';
    }
    if (it.kind === 'note') {
      var one = String(it.content || '').replace(/\s+/g, ' ');
      if (one.length > 60) one = one.slice(0, 60) + '…';
      return hindi ? 'Note: ' + one + ' — save karun?' : 'Note: ' + one + ' — save it?';
    }
    if (it.kind === 'contact') {
      return hindi ? 'Contact: ' + it.name + ' — ' + it.phone + ' save karun?' : 'Contact: ' + it.name + ' — ' + it.phone + ' — save it?';
    }
    if (it.kind === 'vault') {
      var what = it.site || (hindi ? 'ek entry' : 'one entry');
      if (!it.password) {
        return hindi
          ? 'Vault (' + what + ') — password theek se padh nahi paya. Vault khol kar apne form mein bhar lijiye, main wahan bhej dunga.'
          : 'Vault (' + what + ') — I could not read the password clearly. Open the Vault and fill its own form; I will send it there.';
      }
      return hindi
        ? 'Vault (' + what + ') — password mil gaya, save karun? Password is card par nahi likha, aur Vault hi ise rakhega, koi cloud nahi.'
        : 'Vault (' + what + ') — I have the password, save it? It is not shown on this card, and the Vault itself keeps it. Nothing goes to a cloud.';
    }
    return hindi
      ? 'Duty ' + d + ': in ' + it.in1 + ', out ' + it.out1 + ' — save karun?'
      : 'Duty ' + d + ': in ' + it.in1 + ', out ' + it.out1 + ' — save it?';
  }

  /* ---- the write itself (always a promise) ---- */
  function commit(it) {
    if (!it) return Promise.resolve({ ok: false, why: 'nothing to save' });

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
      var id = uid('tx_ai');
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
      if (!write(FIN, db)) return Promise.resolve({ ok: false, why: 'storage' });
      var back = read(FIN);
      var found = (back && back.mm_transactions || []).filter(function (x) { return x && x.id === id; })[0];
      return Promise.resolve(found ? { ok: true, id: id, kind: 'finance', record: found } : { ok: false, why: 'not found after save' });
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
      wt.attendance[it.date] = { status: 'P', in1: it.in1, out1: it.out1, in2: '', out2: '', lunch: lunch > 0, ot: ot };
      if (!write(WT, wt)) return Promise.resolve({ ok: false, why: 'storage' });
      var back2 = read(WT);
      var rec2 = back2 && back2.attendance && back2.attendance[it.date];
      return Promise.resolve(rec2 ? { ok: true, id: it.date, kind: 'worktime', record: rec2, before: before } : { ok: false, why: 'not found after save' });
    }

    if (it.kind === 'calendar' || it.kind === 'reminder') {
      var cal = read(CAL);
      if (!Array.isArray(cal)) cal = [];
      var cid = uid('ev_ai');
      var ev = { id: cid, date: it.date, text: String(it.text || 'Event').slice(0, 120) };
      if (it.time) ev.time = it.time;
      if (it.kind === 'reminder') ev.remind = true;
      cal.push(ev);
      if (!write(CAL, cal)) return Promise.resolve({ ok: false, why: 'storage' });
      var back3 = read(CAL);
      var found3 = (Array.isArray(back3) ? back3 : []).filter(function (x) { return x && x.id === cid; })[0];
      return Promise.resolve(found3 ? { ok: true, id: cid, kind: it.kind, record: found3 } : { ok: false, why: 'not found after save' });
    }

    if (it.kind === 'note') {
      var notes = read(NOTES);
      if (!Array.isArray(notes)) notes = [];
      var nid = Date.now();
      var nd = new Date();
      var label = nd.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }).toUpperCase();
      notes.push({ id: nid, title: String(it.title || 'Note'), content: String(it.content || ''), date: label, mood: '' });
      if (!write(NOTES, notes)) return Promise.resolve({ ok: false, why: 'storage' });
      var backN = read(NOTES);
      var foundN = (Array.isArray(backN) ? backN : []).filter(function (x) { return x && x.id === nid; })[0];
      return Promise.resolve(foundN ? { ok: true, id: nid, kind: 'note', record: foundN } : { ok: false, why: 'not found after save' });
    }

    if (it.kind === 'contact') {
      var list = read(CONTACTS);
      if (!Array.isArray(list)) list = [];
      var same = list.filter(function (c) { return c && String(c.phone || '').replace(/\D/g, '') === String(it.phone).replace(/\D/g, ''); })[0];
      if (same) return Promise.resolve({ ok: false, why: 'that number is already in YugContacts' });
      var kid = uid('c_ai');
      list.push({ id: kid, name: String(it.name || '').slice(0, 40), phone: String(it.phone || '') });
      if (!write(CONTACTS, list)) return Promise.resolve({ ok: false, why: 'storage' });
      var backC = read(CONTACTS);
      var foundC = (Array.isArray(backC) ? backC : []).filter(function (x) { return x && x.id === kid; })[0];
      return Promise.resolve(foundC ? { ok: true, id: kid, kind: 'contact', record: foundC } : { ok: false, why: 'not found after save' });
    }

    if (it.kind === 'task') {
      var tid = uid('t_ai');
      var payload = {
        title: String(it.title || 'Task').slice(0, 120),
        notes: '', due: it.due || '', time: '', repeat: 'none', pri: 1,
        done: false, doneAt: '', createdAt: new Date().toISOString(), source: 'yugmind'
      };
      return ask({ yg: 'yg-store-put', store: 'utilities', id: tid, type: 'task', payload: payload }, 8000).then(function (r) {
        if (r && r.yg === 'yg-store-put-ok') return { ok: true, id: tid, kind: 'task', record: payload, store: true };
        if (r && r.yg === 'yg-locked') return { ok: false, why: 'the app is locked' };
        if (r && r.yg === 'timeout') return { ok: false, why: 'the app did not answer' };
        return { ok: false, why: 'the app could not save it' };
      });
    }

    if (it.kind === 'vault') {
      var item = { site: it.site || '', user: it.user || '', password: it.password || '', note: it.note || '', at: Date.now() };
      return ask({ yg: 'yg-vault-queue', item: item }, 5000).then(function (r) {
        if (r && r.yg === 'yg-vault-queued') return { ok: true, kind: 'vault', queued: true, id: item.at };
        return { ok: false, why: 'the app did not take it' };
      });
    }

    return Promise.resolve({ ok: false, why: 'unknown' });
  }

  /* ---- taking it back ---- */
  function undo(it, result) {
    if (!it || !result || !result.ok) return Promise.resolve({ ok: false });
    if (it.kind === 'finance') {
      var db = read(FIN);
      if (!db || !Array.isArray(db.mm_transactions)) return Promise.resolve({ ok: false });
      var n = db.mm_transactions.length;
      db.mm_transactions = db.mm_transactions.filter(function (x) { return !x || x.id !== result.id; });
      if (db.mm_transactions.length === n) return Promise.resolve({ ok: false });
      return Promise.resolve(write(FIN, db) ? { ok: true } : { ok: false });
    }
    if (it.kind === 'calendar' || it.kind === 'reminder') {
      var cal2 = read(CAL);
      if (!Array.isArray(cal2)) return Promise.resolve({ ok: false });
      var n2 = cal2.length;
      cal2 = cal2.filter(function (x) { return !x || x.id !== result.id; });
      if (cal2.length === n2) return Promise.resolve({ ok: false });
      return Promise.resolve(write(CAL, cal2) ? { ok: true } : { ok: false });
    }
    if (it.kind === 'worktime') {
      var wt = read(WT);
      if (!wt || !wt.attendance) return Promise.resolve({ ok: false });
      if (result.before) wt.attendance[it.date] = result.before;
      else delete wt.attendance[it.date];
      return Promise.resolve(write(WT, wt) ? { ok: true } : { ok: false });
    }
    if (it.kind === 'note') {
      var notes = read(NOTES);
      if (!Array.isArray(notes)) return Promise.resolve({ ok: false });
      var n3 = notes.length;
      notes = notes.filter(function (x) { return !x || x.id !== result.id; });
      if (notes.length === n3) return Promise.resolve({ ok: false });
      return Promise.resolve(write(NOTES, notes) ? { ok: true } : { ok: false });
    }
    if (it.kind === 'contact') {
      var list = read(CONTACTS);
      if (!Array.isArray(list)) return Promise.resolve({ ok: false });
      var n4 = list.length;
      list = list.filter(function (x) { return !x || x.id !== result.id; });
      if (list.length === n4) return Promise.resolve({ ok: false });
      return Promise.resolve(write(CONTACTS, list) ? { ok: true } : { ok: false });
    }
    if (it.kind === 'task') {
      return ask({ yg: 'yg-store-del', store: 'utilities', id: result.id }, 8000).then(function (r) {
        return { ok: !!(r && r.yg === 'yg-store-del-ok') };
      });
    }
    if (it.kind === 'vault') {
      return ask({ yg: 'yg-vault-unqueue', id: result.id }, 5000).then(function (r) {
        return { ok: !!(r && r.yg === 'yg-vault-unqueued') };
      });
    }
    return Promise.resolve({ ok: false });
  }

  /* ================= reading back: his own records ================= */

  function hindiLike(t) {
    return /\b(kitna|kitne|kitni|kya|kaisa|kaisi|batao|bata|mera|meri|mere|hai|hain|karo|dikhao|dikha)\b/i.test(t) || /[\u0900-\u097F]/.test(t);
  }

  /* which stretch of time is he asking about? */
  function periodOf(t) {
    var now = new Date();
    var today = todayKey(now);
    if (/\b(pichle mahine|last month|previous month)\b/i.test(t)) {
      var pm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return { kind: 'month', year: pm.getFullYear(), month: pm.getMonth() + 1, label: monthName(pm, true) };
    }
    if (/\b(is mahine|this month|current month|mahine ka|mahine mein)\b/i.test(t)) {
      return { kind: 'month', year: now.getFullYear(), month: now.getMonth() + 1, label: monthName(now, false) };
    }
    if (/\b(saal|year|sal bhar|is saal)\b/i.test(t)) return { kind: 'year', year: now.getFullYear(), label: String(now.getFullYear()) };
    if (/\b(kal|yesterday)\b/i.test(t)) { var y = new Date(now); y.setDate(y.getDate() - 1); return { kind: 'day', date: todayKey(y), label: todayKey(y) }; }
    var d = dateFrom(t);
    if (d) return { kind: 'day', date: d, label: d };
    if (/\b(aaj|today)\b/i.test(t)) return { kind: 'day', date: today, label: 'today' };
    return { kind: 'all', label: 'all' };
  }

  function monthName(d, prev) {
    try { return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); } catch (e) { return prev ? 'last month' : 'this month'; }
  }

  function inPeriod(dateStr, p) {
    var d = String(dateStr || '');
    if (!d) return false;
    if (p.kind === 'all') return true;
    if (p.kind === 'year') return d.slice(0, 4) === String(p.year);
    if (p.kind === 'month') return d.slice(0, 7) === p.year + '-' + ('0' + p.month).slice(-2);
    return d.slice(0, 10) === p.date;
  }

  /* ---- money ---- */
  function moneyOverview(t) {
    var db = read(FIN);
    var tx = (db && Array.isArray(db.mm_transactions)) ? db.mm_transactions : [];
    var p = periodOf(t);
    var rows = tx.filter(function (x) { return x && inPeriod(x.date, p); });
    var income = 0, expense = 0, byCat = {};
    rows.forEach(function (x) {
      var amt = Math.abs(num(x.amount));
      if (x.type === 'income') income += amt;
      else { expense += amt; var c = x.category || 'Other'; byCat[c] = (byCat[c] || 0) + amt; }
    });
    var cats = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; }).slice(0, 3);
    var hi = hindiLike(t);
    if (!rows.length) {
      return hi
        ? 'Is ' + p.label + ' ka koi record Finance Manager mein nahi hai.'
        : 'There is no entry in Finance Manager for ' + p.label + ' yet.';
    }
    var lines = [];
    if (hi) {
      lines.push(p.label + ': kharcha ' + rupees(expense) + ', aay ' + rupees(income) + ', bacha ' + rupees(income - expense) + '.');
      if (cats.length) lines.push('Sabse zyada: ' + cats.map(function (c) { return c + ' ' + rupees(byCat[c]); }).join(', ') + '.');
      lines.push('Ye ' + rows.length + ' entry se nikala hai, Finance Manager ke apne record se.');
    } else {
      lines.push(p.label + ': spent ' + rupees(expense) + ', received ' + rupees(income) + ', left ' + rupees(income - expense) + '.');
      if (cats.length) lines.push('Biggest: ' + cats.map(function (c) { return c + ' ' + rupees(byCat[c]); }).join(', ') + '.');
      lines.push('Worked out from ' + rows.length + ' entries in Finance Manager itself.');
    }
    return lines.join('\n');
  }

  /* ---- duty ---- */
  function dutyOverview(t) {
    var wt = read(WT);
    var att = (wt && wt.attendance) || {};
    var p = periodOf(t);
    var prof = (wt && wt.profile) || {};
    var duty = num(prof.duty) || 8;
    var lunch = num(prof.lunchDur) || 0;
    var mins = function (s) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
    var days = 0, hours = 0, ot = 0, half = 0, leave = 0, absent = 0;
    Object.keys(att).forEach(function (k) {
      if (!inPeriod(k, p)) return;
      var a = att[k] || {};
      if (a.status === 'P') {
        days++;
        var i1 = mins(a.in1), o1 = mins(a.out1);
        if (i1 != null && o1 != null && o1 > i1) hours += Math.max(0, (o1 - i1 - (a.lunch ? lunch : 0)) / 60);
        ot += num(a.ot);
      } else if (a.status === 'HD' || a.status === 'H') half++;
      else if (a.status === 'L') leave++;
      else if (a.status === 'A') absent++;
    });
    var hi = hindiLike(t);
    if (!days && !half && !leave && !absent) {
      return hi
        ? 'Is ' + p.label + ' mein WorkTime Pro mein koi duty nahi hai.'
        : 'WorkTime Pro has no duty recorded for ' + p.label + '.';
    }
    var total = Math.round(hours * 10) / 10;
    if (hi) {
      var s = p.label + ': ' + days + ' din present, ' + total + ' ghante kaam';
      if (ot) s += ', overtime ' + ot + ' ghante';
      if (half) s += ', ' + half + ' aadha din';
      if (leave) s += ', ' + leave + ' chhutti';
      if (absent) s += ', ' + absent + ' absent';
      return s + '. Ye WorkTime Pro ke apne attendance se nikala hai.';
    }
    var e = p.label + ': ' + days + ' present, ' + total + ' hours worked';
    if (ot) e += ', overtime ' + ot + ' h';
    if (half) e += ', ' + half + ' half day';
    if (leave) e += ', ' + leave + ' leave';
    if (absent) e += ', ' + absent + ' absent';
    return e + '. Worked out from WorkTime Pro\'s own attendance.';
  }

  /* ---- notes, contacts, calendar ---- */
  function notesLookup(t) {
    if (!/(note|diary|likha|likhi|yaad)/i.test(t)) return null;
    var notes = read(NOTES);
    if (!Array.isArray(notes) || !notes.length) return null;
    var words = String(t).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(function (w) { return w.length > 3; });
    var hits = notes.filter(function (n) {
      var body = (String(n.title || '') + ' ' + String(n.content || '')).toLowerCase();
      return words.some(function (w) { return body.indexOf(w) >= 0; });
    });
    if (!hits.length) return null;
    var hi = hindiLike(t);
    var last = hits[hits.length - 1];
    var body = String(last.content || last.title || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (body.length > 240) body = body.slice(0, 240) + '…';
    return (hi ? 'YugNotes mein mila (' + last.date + '): ' : 'Found in YugNotes (' + last.date + '): ') + body;
  }

  function contactsLookup(t) {
    if (!/(contact|number|phone|kitna hai)/i.test(t)) return null;
    var list = read(CONTACTS);
    if (!Array.isArray(list) || !list.length) return null;
    var low = String(t).toLowerCase();
    var hit = list.filter(function (c) { return c && c.name && low.indexOf(String(c.name).toLowerCase()) >= 0; })[0];
    if (!hit) return null;
    var hi = hindiLike(t);
    return hi ? (hit.name + ' ka number ' + hit.phone + ' hai (YugContacts).') : (hit.name + '\'s number is ' + hit.phone + ' (YugContacts).');
  }

  function calendarLookup(t) {
    if (!/(calendar|event|meeting|appointment|reminder|yaad|aaj|kal|schedule|program)/i.test(t)) return null;
    if (/(add|save|rakh|likh|dal|daal|set|jod)/i.test(t)) return null;
    var cal = read(CAL);
    if (!Array.isArray(cal) || !cal.length) return null;
    var p = periodOf(t);
    var rows = cal.filter(function (x) { return x && inPeriod(x.date, p); })
      .sort(function (a, b) { return String(a.time || '').localeCompare(String(b.time || '')); });
    if (!rows.length) return null;
    var hi = hindiLike(t);
    var lines = rows.slice(0, 8).map(function (x) {
      return '• ' + (x.date === todayKey() ? (hi ? 'aaj' : 'today') : x.date) + (x.time ? ' ' + x.time : '') + ' — ' + String(x.text || '').slice(0, 80);
    });
    return (hi ? 'Calendar mein ' + p.label + ' ke liye:' : 'In the Calendar for ' + p.label + ':') + '\n' + lines.join('\n');
  }

  function wantsOverview(t) {
    return /(overview|summary|hisab|hisaab|kitna|kitne|total|batao|bata do|explain|samjhao|samjha do|kaisa raha|kaisi rahi|report)/i.test(t);
  }

  /* ---- tasks (they live in the app's encrypted store, so this is a promise) ---- */
  function tasksOverview(t) {
    if (!/(task|tasks|kaam|todo|to do|pending|bacha kaam)/i.test(t)) return Promise.resolve(null);
    return ask({ yg: 'yg-store-all', store: 'utilities' }, 6000).then(function (r) {
      if (!r || r.yg !== 'yg-store-all-ok' || !Array.isArray(r.recs)) return null;
      var tasks = r.recs.filter(function (x) { return x && (x.title || (x.data && x.data.title)); })
        .map(function (x) { return x.title ? x : x.data; });
      var hi = hindiLike(t);
      if (!tasks.length) return hi ? 'Abhi koi kaam saved nahi hai.' : 'No tasks are saved yet.';
      var today = todayKey();
      var open = tasks.filter(function (x) { return !x.done; });
      var dueToday = open.filter(function (x) { return String(x.due || '').slice(0, 10) === today; });
      var late = open.filter(function (x) { return x.due && String(x.due).slice(0, 10) < today; });
      var lines = [hi ? ('Kaam: ' + open.length + ' baaki, ' + tasks.length + ' total saved.') : ('Tasks: ' + open.length + ' open, ' + tasks.length + ' saved in all.')];
      if (dueToday.length) lines.push((hi ? 'Aaj: ' : 'Today: ') + dueToday.map(function (x) { return String(x.title).slice(0, 40); }).join(', '));
      if (late.length) lines.push((hi ? 'Der se: ' : 'Overdue: ') + late.map(function (x) { return String(x.title).slice(0, 40); }).join(', '));
      var next = open.filter(function (x) { return x.due && String(x.due).slice(0, 10) > today; })
        .sort(function (a, b) { return String(a.due).localeCompare(String(b.due)); })[0];
      if (next) lines.push((hi ? 'Agla: ' : 'Next: ') + String(next.title).slice(0, 40) + ' (' + String(next.due).slice(0, 10) + ')');
      return lines.join('\n');
    }).catch(function () { return null; });
  }

  /* the one door the chat page uses for a question about his own records */
  function summary(text) {
    var t = String(text || '');
    if (!t.trim()) return Promise.resolve(null);
    var q = t.toLowerCase();
    var money = /(kharch|kharcha|expense|income|kamai|aay|bacha|bachat|balance|net worth|kitna kharch|paisa|rupaye|rupees|money|salary|tankhwah|budget)/i.test(q);
    var duty = /(duty|present|attendance|overtime|\bot\b|kaam kiya|hours|ghante|worktime|salary slip|paid days)/i.test(q);
    if (money) return Promise.resolve(moneyOverview(t));
    if (duty) return Promise.resolve(dutyOverview(t));
    if (/(task|tasks|kaam|todo|pending)/i.test(q)) return tasksOverview(t).then(function (a) { return a || null; });
    var n = notesLookup(t); if (n) return Promise.resolve(n);
    var c = contactsLookup(t); if (c) return Promise.resolve(c);
    var e = calendarLookup(t); if (e) return Promise.resolve(e);
    return Promise.resolve(null);
  }

  global.YugWriter = {
    parse: parse, preview: preview, commit: commit, undo: undo,
    rupees: rupees, todayKey: todayKey, esc: esc,
    summary: summary, moneyOverview: moneyOverview, dutyOverview: dutyOverview,
    tasksOverview: tasksOverview
  };
})(typeof window !== 'undefined' ? window : globalThis);
