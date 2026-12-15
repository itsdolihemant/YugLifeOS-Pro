/* YugLife OS Pro — Finance Manager
   Phase 5. Every figure on screen comes from records the user typed; nothing is estimated.

   Money rules this file follows:
   - one record per transaction, encrypted by the core store under the app key
   - amounts are stored as numbers, never as formatted strings
   - the month on screen is the only thing the totals depend on
   - a loan's outstanding figure is what was promised minus what was paid, never a guess
*/
(function (global) {
  'use strict';

  var C = window.YugCore;
  var I = window.YLP_I18N;
  var ctx = null;

  var STORE = 'finance';

  var db = { tx: [], cat: [], budget: [], loan: [], goal: [], meta: [] };
  var state = { month: '', year: '', q: '', filter: 'all' };
  var cache = { ready: false, income: 0, expense: 0, has: false, month: '' };

  function t(k, p) { return I.t(k, p); }
  function esc(v) { return ctx.esc(v); }
  function money(n) { return ctx.money(n); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function uid(prefix) {
    var r = '';
    try {
      var a = new Uint8Array(8);
      (window.crypto || window.msCrypto).getRandomValues(a);
      for (var i = 0; i < a.length; i++) r += ('0' + a[i].toString(16)).slice(-2);
    } catch (e) { r = String(Date.now()) + Math.random().toString(16).slice(2, 8); }
    return prefix + '_' + r;
  }

  /* ---------------- pure calculations ---------------- */
  function monthOf(iso) { return String(iso || '').slice(0, 7); }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function thisMonth() { return todayISO().slice(0, 7); }

  function shiftMonth(key, delta) {
    var y = Number(key.slice(0, 4));
    var m = Number(key.slice(5, 7)) - 1 + delta;
    y += Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    return y + '-' + pad2(m + 1);
  }

  function monthLabel(key) {
    var y = Number(key.slice(0, 4));
    var m = Number(key.slice(5, 7)) - 1;
    try {
      return new Intl.DateTimeFormat(I.get() === 'hi' ? 'hi-IN' : 'en-IN', { month: 'long', year: 'numeric' })
        .format(new Date(y, m, 1));
    } catch (e) { return key; }
  }

  function shortMonth(key) {
    var y = Number(key.slice(0, 4));
    var m = Number(key.slice(5, 7)) - 1;
    try {
      return new Intl.DateTimeFormat(I.get() === 'hi' ? 'hi-IN' : 'en-IN', { month: 'short' })
        .format(new Date(y, m, 1));
    } catch (e) { return key.slice(5, 7); }
  }

  function dayLabel(iso) {
    var parts = String(iso || '').split('-');
    if (parts.length !== 3) return iso;
    try {
      return new Intl.DateTimeFormat(I.get() === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' })
        .format(new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
    } catch (e) { return iso; }
  }

  function totals(txs, month) {
    var out = { income: 0, expense: 0 };
    for (var i = 0; i < txs.length; i++) {
      var x = txs[i];
      if (month && monthOf(x.date) !== month) continue;
      var amt = Number(x.amount) || 0;
      if (x.type === 'income') out.income += amt;
      else if (x.type === 'expense') out.expense += amt;
    }
    out.net = out.income - out.expense;
    return out;
  }

  function byCategory(txs, month, type) {
    var map = {};
    for (var i = 0; i < txs.length; i++) {
      var x = txs[i];
      if (x.type !== type) continue;
      if (month && monthOf(x.date) !== month) continue;
      var k = x.cat || '';
      map[k] = (map[k] || 0) + (Number(x.amount) || 0);
    }
    return Object.keys(map).map(function (k) { return { cat: k, amount: map[k] }; })
      .sort(function (a, b) { return b.amount - a.amount; });
  }

  /* EMI: standard reducing-balance formula. rate is annual percent. */
  function emi(principal, ratePct, months) {
    var P = Number(principal) || 0;
    var n = Math.round(Number(months) || 0);
    var r = (Number(ratePct) || 0) / 1200;
    if (P <= 0 || n <= 0) return 0;
    if (r <= 0) return Math.round(P / n);
    var f = Math.pow(1 + r, n);
    return Math.round(P * r * f / (f - 1));
  }

  function loanTotals(loan) {
    var n = Math.round(Number(loan.months) || 0);
    var per = Number(loan.emi) || emi(loan.principal, loan.rate, loan.months);
    var payable = per * n;
    var paid = 0;
    (loan.payments || []).forEach(function (p) { paid += Number(p.amount) || 0; });
    return {
      emi: per,
      payable: payable,
      paid: paid,
      outstanding: Math.max(0, payable - paid),
      interest: Math.max(0, payable - (Number(loan.principal) || 0)),
      closed: payable > 0 && paid >= payable
    };
  }

  function goalProgress(goal) {
    var target = Number(goal.target) || 0;
    var saved = Number(goal.saved) || 0;
    return { target: target, saved: saved, pct: target > 0 ? Math.min(100, Math.round(saved / target * 100)) : 0 };
  }

  /* ---------------- data ---------------- */
  function save(rec) { return C.store.put(STORE, rec.id, rec.kind, rec); }

  async function loadAll() {
    var rows = await C.store.all(STORE);
    db = { tx: [], cat: [], budget: [], loan: [], goal: [], meta: [] };
    var corrupt = 0;
    rows.forEach(function (r) {
      if (!r || r.corrupt || !r.data) { corrupt++; return; }
      var d = r.data;
      if (db[d.kind]) db[d.kind].push(d);
    });
    var seeded = db.meta.some(function (m) { return m.id === 'meta_seeded'; });
    if (!seeded) await seedCategories();
    if (!state.month) state.month = thisMonth();
    recompute();
    return corrupt;
  }

  async function seedCategories() {
    var expense = ['Food', 'Grocery', 'Rent', 'Transport', 'Bills', 'Health', 'Education', 'Shopping', 'Other'];
    var income = ['Salary', 'Business', 'Interest', 'Gift', 'Other'];
    for (var i = 0; i < expense.length; i++) {
      var e = { id: 'cat_' + expense[i].toLowerCase(), kind: 'cat', type: 'expense', name: expense[i], seed: true };
      db.cat.push(e); await save(e);
    }
    for (var j = 0; j < income.length; j++) {
      var n = { id: 'cat_i_' + income[j].toLowerCase(), kind: 'cat', type: 'income', name: income[j], seed: true };
      db.cat.push(n); await save(n);
    }
    var m = { id: 'meta_seeded', kind: 'meta', seededAt: new Date().toISOString() };
    db.meta.push(m); await save(m);
  }

  function cats(type) {
    return db.cat.filter(function (c) { return c.type === type; })
      .sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
  }

  function budgetFor(month) {
    for (var i = 0; i < db.budget.length; i++) if (db.budget[i].month === month) return db.budget[i];
    return null;
  }

  function recompute() {
    var m = state.month || thisMonth();
    var tot = totals(db.tx, m);
    cache = { ready: true, income: tot.income, expense: tot.expense, has: db.tx.length > 0, month: m };
  }

  function monthTransactions(month, filter, q) {
    var needle = String(q || '').trim().toLowerCase();
    return db.tx.filter(function (x) {
      if (month && monthOf(x.date) !== month) return false;
      if (filter && filter !== 'all' && x.type !== filter) return false;
      if (!needle) return true;
      var hay = (String(x.note || '') + ' ' + String(x.cat || '') + ' ' + String(x.mode || '')).toLowerCase();
      return hay.indexOf(needle) !== -1;
    }).sort(function (a, b) {
      if (a.date === b.date) return String(b.id).localeCompare(String(a.id));
      return String(b.date).localeCompare(String(a.date));
    });
  }

  /* ---------------- small view pieces ---------------- */
  function bar(pct, tone) {
    var p = Math.max(0, Math.min(100, Number(pct) || 0));
    return '<div class="fbar' + (tone ? ' ' + tone : '') + '"><span style="width:' + p + '%"></span></div>';
  }

  function monthNav(month) {
    return '<div class="fnav">' +
      '<button class="iconbtn sm" data-fin="month" data-dir="-1" aria-label="' + esc(t('fin.prevMonth')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<b class="tnum">' + esc(monthLabel(month)) + '</b>' +
      '<button class="iconbtn sm" data-fin="month" data-dir="1" aria-label="' + esc(t('fin.nextMonth')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button>' +
      '</div>';
  }

  function txRow(x, opts) {
    var isIn = x.type === 'income';
    var sign = isIn ? '+' : '\u2212';
    var inner = '<span class="ft"><b>' + esc(x.cat || t('fin.uncategorised')) + '</b>' +
      '<span>' + esc(dayLabel(x.date)) + (x.note ? ' \u00b7 ' + esc(x.note) : '') + '</span></span>' +
      '<span class="fa ' + (isIn ? 'in' : 'out') + '">' + sign + esc(money(x.amount)) + '</span>';
    if (opts && opts.editable === false) return '<div class="frow">' + inner + '</div>';
    return '<button class="frow" data-fin="edit" data-id="' + esc(x.id) + '">' + inner + '</button>';
  }

  /* ---------------- views ---------------- */
  function viewOverview() {
    var m = state.month;
    var tot = totals(db.tx, m);
    var recent = monthTransactions(m, 'all', '').slice(0, 5);
    var bud = budgetFor(m);
    var budSpent = tot.expense;
    var budPct = bud && bud.total > 0 ? Math.round(budSpent / bud.total * 100) : 0;
    var cats = byCategory(db.tx, m, 'expense').slice(0, 4);

    var html = '<div class="viewhead"><button class="back" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('fin.title')) + '</h1></div>' +
      '<p class="lead">' + esc(t('fin.lead')) + '</p>' + monthNav(m);

    html += '<section class="card"><div class="stats fstats">' +
      '<div class="stat"><div class="k">' + esc(t('fin.income')) + '</div><div class="v tnum">' + esc(money(tot.income)) + '</div></div>' +
      '<div class="stat"><div class="k">' + esc(t('fin.expense')) + '</div><div class="v tnum">' + esc(money(tot.expense)) + '</div></div>' +
      '<div class="stat"><div class="k">' + esc(t('fin.net')) + '</div><div class="v tnum ' + (tot.net < 0 ? 'neg' : '') + '">' + esc(money(tot.net)) + '</div></div>' +
      '</div>' +
      '<div class="factions">' +
      '<button class="btn" data-go="/finance/add?type=income">' + esc(t('fin.addIncome')) + '</button>' +
      '<button class="btn ghost" data-go="/finance/add?type=expense">' + esc(t('fin.addExpense')) + '</button>' +
      '</div></section>';

    html += '<section class="card"><div class="card-h"><span class="dot d-blue"></span><h2>' + esc(t('fin.budget')) + '</h2>' +
      '<span class="right chip mute">' + esc(t('fin.thisMonth')) + '</span></div>' +
      (bud && bud.total > 0
        ? '<div class="fkv"><span>' + esc(t('fin.spentOf', { spent: money(budSpent), total: money(bud.total) })) + '</span>' +
          '<b class="tnum' + (budPct > 100 ? ' neg' : '') + '">' + budPct + '%</b></div>' + bar(budPct, budPct > 100 ? 'over' : '') +
          '<p class="note">' + esc(budPct > 100 ? t('fin.overBudget') : t('fin.withinBudget')) + '</p>'
        : ctx.empty(t('fin.noBudget'), t('fin.noBudgetNote'))) +
      '<div class="actions"><button class="btn ghost small" data-go="/finance/budget">' + esc(t('fin.setBudget')) + '</button></div>' +
      '</section>';

    html += '<section class="card"><div class="card-h"><span class="dot d-green"></span><h2>' + esc(t('fin.recent')) + '</h2>' +
      '<span class="right chip mute">' + recent.length + '</span></div>' +
      (recent.length ? recent.map(function (x) { return txRow(x); }).join('')
        : ctx.empty(t('fin.noEntries'), t('fin.noEntriesNote'))) +
      '<div class="actions"><button class="btn ghost small" data-go="/finance/tx">' + esc(t('fin.allTx')) + '</button></div>' +
      '</section>';

    if (cats.length) {
      html += '<section class="card"><div class="card-h"><span class="dot d-orange"></span><h2>' + esc(t('fin.topCats')) + '</h2></div>' +
        cats.map(function (c) {
          var pct = tot.expense > 0 ? Math.round(c.amount / tot.expense * 100) : 0;
          return '<div class="fcat"><div class="fkv"><span>' + esc(c.cat || t('fin.uncategorised')) + '</span><b class="tnum">' + esc(money(c.amount)) + '</b></div>' + bar(pct, 'orange') + '</div>';
        }).join('') + '</section>';
    }

    html += '<div class="sgroup"><h2>' + esc(t('fin.more')) + '</h2>' +
      ctx.srow('/finance/tx', t('fin.allTx'), t('fin.allTxSub')) +
      ctx.srow('/finance/cats', t('fin.categories'), t('fin.categoriesSub')) +
      ctx.srow('/finance/budget', t('fin.budget'), t('fin.budgetSub')) +
      ctx.srow('/finance/loans', t('fin.loans'), t('fin.loansSub')) +
      ctx.srow('/finance/goals', t('fin.goals'), t('fin.goalsSub')) +
      ctx.srow('/finance/reports', t('fin.reports'), t('fin.reportsSub')) +
      '</div>';

    return html;
  }

  function viewAdd(params) {
    var id = params.get('id') || '';
    var type = params.get('type') === 'income' ? 'income' : 'expense';
    var editing = null;
    if (id) {
      for (var i = 0; i < db.tx.length; i++) if (db.tx[i].id === id) editing = db.tx[i];
    }
    if (editing) type = editing.type;
    var catList = cats(type);
    var chosen = editing ? editing.cat : (catList.length ? catList[0].name : '');
    var date = editing ? editing.date : todayISO();
    var modes = ['cash', 'upi', 'card', 'bank'];

    var html = '<div class="viewhead"><button class="back" data-go="/finance" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(editing ? t('fin.editEntry') : (type === 'income' ? t('fin.addIncome') : t('fin.addExpense'))) + '</h1></div>' +
      '<form class="fcard" id="txForm" novalidate>' +
      '<div class="ftype" role="tablist">' +
      '<button type="button" class="ftype-b' + (type === 'expense' ? ' on' : '') + '" data-fin="type" data-type="expense">' + esc(t('fin.expense')) + '</button>' +
      '<button type="button" class="ftype-b' + (type === 'income' ? ' on' : '') + '" data-fin="type" data-type="income">' + esc(t('fin.income')) + '</button>' +
      '</div>' +
      '<input type="hidden" id="txType" value="' + type + '">' +
      '<div class="field"><label for="txAmt">' + esc(t('fin.amount')) + '</label>' +
      '<input class="input tnum" id="txAmt" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="' + (editing ? esc(String(editing.amount)) : '') + '"></div>' +
      '<div class="field"><label for="txCat">' + esc(t('fin.category')) + '</label>' +
      '<select class="select" id="txCat">' + catList.map(function (c) {
        return '<option value="' + esc(c.name) + '"' + (c.name === chosen ? ' selected' : '') + '>' + esc(c.name) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label for="txDate">' + esc(t('fin.date')) + '</label>' +
      '<input class="input" id="txDate" type="date" value="' + esc(date) + '"></div>' +
      '<div class="field"><label for="txMode">' + esc(t('fin.paidWith')) + '</label>' +
      '<select class="select" id="txMode">' + modes.map(function (m) {
        return '<option value="' + m + '"' + (editing && editing.mode === m ? ' selected' : '') + '>' + esc(t('fin.mode.' + m)) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label for="txNote">' + esc(t('fin.note')) + '</label>' +
      '<input class="input" id="txNote" type="text" maxlength="80" autocomplete="off" value="' + (editing ? esc(editing.note || '') : '') + '"></div>' +
      '<div class="err" id="txErr"></div>' +
      '<div class="actions"><button class="btn" id="txSave" type="submit">' + esc(t('common.save')) + '</button>' +
      (editing ? '<button class="btn ghost danger-ghost" type="button" id="txDel">' + esc(t('common.delete')) + '</button>' : '') +
      '</div></form>';
    return html;
  }

  function viewList() {
    var list = monthTransactions(state.month, state.filter, state.q);
    var tot = totals(list, '');
    var chips = ['all', 'income', 'expense'].map(function (f) {
      return '<button class="fchip' + (state.filter === f ? ' on' : '') + '" data-fin="filter" data-f="' + f + '">' +
        esc(t('fin.filter.' + f)) + '</button>';
    }).join('');
    return '<div class="viewhead"><button class="back" data-go="/finance" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('fin.allTx')) + '</h1></div>' + monthNav(state.month) +
      '<div class="fsearch"><input class="input" id="txSearch" type="search" placeholder="' + esc(t('fin.searchPlaceholder')) + '" value="' + esc(state.q) + '" autocomplete="off"></div>' +
      '<div class="fchips">' + chips + '</div>' +
      '<p class="note tnum">' + esc(t('fin.listTotals', { n: list.length, inc: money(tot.income), exp: money(tot.expense) })) + '</p>' +
      (list.length ? '<div class="flist">' + list.map(function (x) { return txRow(x); }).join('') + '</div>'
        : ctx.empty(t('fin.noResults'), t('fin.noResultsNote')));
  }

  function viewCategories() {
    function group(type) {
      var list = cats(type);
      return '<section class="card"><div class="card-h"><span class="dot ' + (type === 'income' ? 'd-green' : 'd-blue') + '"></span>' +
        '<h2>' + esc(t(type === 'income' ? 'fin.incomeCats' : 'fin.expenseCats')) + '</h2><span class="right chip mute">' + list.length + '</span></div>' +
        (list.length ? list.map(function (c) {
          return '<div class="frow static"><span class="ft"><b>' + esc(c.name) + '</b></span>' +
            '<span class="fa"><button class="linkbtn" data-fin="delcat" data-id="' + esc(c.id) + '">' + esc(t('common.delete')) + '</button></span></div>';
        }).join('') : ctx.empty(t('fin.noCats'), t('fin.noCatsNote'))) +
        '<form class="fadd" data-fin="addcat" data-type="' + type + '">' +
        '<input class="input" name="name" type="text" maxlength="24" placeholder="' + esc(t('fin.newCategory')) + '" autocomplete="off">' +
        '<button class="btn small" type="submit">' + esc(t('common.add')) + '</button></form>' +
        '</section>';
    }
    return '<div class="viewhead"><button class="back" data-go="/finance" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('fin.categories')) + '</h1></div>' +
      '<p class="lead">' + esc(t('fin.categoriesLead')) + '</p>' + group('expense') + group('income');
  }

  function viewBudget() {
    var m = state.month;
    var bud = budgetFor(m);
    var tot = totals(db.tx, m);
    var pct = bud && bud.total > 0 ? Math.round(tot.expense / bud.total * 100) : 0;
    var rows = byCategory(db.tx, m, 'expense');
    return '<div class="viewhead"><button class="back" data-go="/finance" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('fin.budget')) + '</h1></div>' + monthNav(m) +
      '<form class="fcard" id="budForm">' +
      '<div class="field"><label for="budTotal">' + esc(t('fin.budgetAmount')) + '</label>' +
      '<input class="input tnum" id="budTotal" type="text" inputmode="decimal" placeholder="0" value="' + (bud && bud.total ? esc(String(bud.total)) : '') + '">' +
      '<div class="hint">' + esc(t('fin.budgetHint')) + '</div></div>' +
      '<div class="actions"><button class="btn" type="submit">' + esc(t('common.save')) + '</button>' +
      (bud ? '<button class="btn ghost danger-ghost" type="button" id="budDel">' + esc(t('fin.clearBudget')) + '</button>' : '') +
      '</div></form>' +
      (bud && bud.total > 0
        ? '<section class="card"><div class="card-h"><span class="dot d-blue"></span><h2>' + esc(t('fin.budgetUse')) + '</h2></div>' +
          '<div class="fkv"><span>' + esc(t('fin.spentOf', { spent: money(tot.expense), total: money(bud.total) })) + '</span>' +
          '<b class="tnum' + (pct > 100 ? ' neg' : '') + '">' + pct + '%</b></div>' + bar(pct, pct > 100 ? 'over' : '') +
          '<div class="fkv"><span>' + esc(t('fin.left')) + '</span><b class="tnum">' + esc(money(Math.max(0, bud.total - tot.expense))) + '</b></div>' +
          '</section>'
        : '') +
      (rows.length ? '<section class="card"><div class="card-h"><span class="dot d-orange"></span><h2>' + esc(t('fin.spentByCat')) + '</h2></div>' +
        rows.map(function (c) {
          var p = tot.expense > 0 ? Math.round(c.amount / tot.expense * 100) : 0;
          return '<div class="fcat"><div class="fkv"><span>' + esc(c.cat || t('fin.uncategorised')) + '</span><b class="tnum">' + esc(money(c.amount)) + '</b></div>' + bar(p, 'orange') + '</div>';
        }).join('') + '</section>' : '');
  }

  function viewLoans() {
    var list = db.loan.slice().sort(function (a, b) { return String(b.start).localeCompare(String(a.start)); });
    var html = '<div class="viewhead"><button class="back" data-go="/finance" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('fin.loans')) + '</h1></div>' +
      '<p class="lead">' + esc(t('fin.loansLead')) + '</p>';

    if (list.length) {
      html += list.map(function (l) {
        var s = loanTotals(l);
        var paidPct = s.payable > 0 ? Math.round(s.paid / s.payable * 100) : 0;
        return '<section class="card"><div class="card-h"><span class="dot ' + (l.dir === 'lent' ? 'd-green' : 'd-orange') + '"></span>' +
          '<h2>' + esc(l.name) + '</h2><span class="right chip ' + (s.closed ? 'mute' : 'warn') + '">' +
          esc(s.closed ? t('fin.closed') : (l.dir === 'lent' ? t('fin.lent') : t('fin.borrowed'))) + '</span></div>' +
          '<div class="fkv"><span>' + esc(t('fin.outstanding')) + '</span><b class="tnum">' + esc(money(s.outstanding)) + '</b></div>' +
          '<div class="fkv"><span>' + esc(t('fin.emi')) + '</span><b class="tnum">' + esc(money(s.emi)) + '</b></div>' +
          '<div class="fkv"><span>' + esc(t('fin.paidOf', { paid: money(s.paid), total: money(s.payable) })) + '</span><b class="tnum">' + paidPct + '%</b></div>' +
          bar(paidPct, l.dir === 'lent' ? 'green' : 'orange') +
          (s.closed ? '' : '<form class="fadd" data-fin="payloan" data-id="' + esc(l.id) + '">' +
            '<input class="input tnum" name="amount" type="text" inputmode="decimal" placeholder="' + esc(String(s.emi)) + '">' +
            '<button class="btn small" type="submit">' + esc(t('fin.recordPayment')) + '</button></form>') +
          '<div class="actions"><button class="btn ghost small" data-fin="dellloan" data-id="' + esc(l.id) + '">' + esc(t('common.delete')) + '</button></div>' +
          '</section>';
      }).join('');
    } else {
      html += '<section class="card">' + ctx.empty(t('fin.noLoans'), t('fin.noLoansNote')) + '</section>';
    }

    html += '<section class="card"><div class="card-h"><span class="dot d-blue"></span><h2>' + esc(t('fin.addLoan')) + '</h2></div>' +
      '<form class="fcard flat" id="loanForm">' +
      '<div class="field"><label for="lnName">' + esc(t('fin.loanName')) + '</label><input class="input" id="lnName" type="text" maxlength="40" autocomplete="off"></div>' +
      '<div class="field"><label for="lnDir">' + esc(t('fin.direction')) + '</label><select class="select" id="lnDir">' +
      '<option value="borrowed">' + esc(t('fin.borrowed')) + '</option><option value="lent">' + esc(t('fin.lent')) + '</option></select></div>' +
      '<div class="field"><label for="lnP">' + esc(t('fin.principal')) + '</label><input class="input tnum" id="lnP" type="text" inputmode="decimal" placeholder="0"></div>' +
      '<div class="field"><label for="lnR">' + esc(t('fin.rate')) + '</label><input class="input tnum" id="lnR" type="text" inputmode="decimal" placeholder="0"></div>' +
      '<div class="field"><label for="lnN">' + esc(t('fin.months')) + '</label><input class="input tnum" id="lnN" type="text" inputmode="numeric" placeholder="12"></div>' +
      '<div class="field"><label for="lnS">' + esc(t('fin.startDate')) + '</label><input class="input" id="lnS" type="date" value="' + todayISO() + '"></div>' +
      '<p class="note" id="lnPreview">' + esc(t('fin.emiPreviewEmpty')) + '</p>' +
      '<div class="err" id="lnErr"></div>' +
      '<div class="actions"><button class="btn" type="submit">' + esc(t('fin.addLoan')) + '</button></div>' +
      '</form></section>';
    return html;
  }

  function viewGoals() {
    var list = db.goal.slice();
    var html = '<div class="viewhead"><button class="back" data-go="/finance" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('fin.goals')) + '</h1></div>' +
      '<p class="lead">' + esc(t('fin.goalsLead')) + '</p>';
    if (list.length) {
      html += list.map(function (g) {
        var p = goalProgress(g);
        return '<section class="card"><div class="card-h"><span class="dot d-purple"></span><h2>' + esc(g.name) + '</h2>' +
          '<span class="right chip mute">' + p.pct + '%</span></div>' +
          '<div class="fkv"><span>' + esc(t('fin.savedOf', { saved: money(p.saved), target: money(p.target) })) + '</span>' +
          '<b class="tnum">' + esc(money(Math.max(0, p.target - p.saved))) + '</b></div>' + bar(p.pct, 'purple') +
          '<form class="fadd" data-fin="addsave" data-id="' + esc(g.id) + '">' +
          '<input class="input tnum" name="amount" type="text" inputmode="decimal" placeholder="0">' +
          '<button class="btn small" type="submit">' + esc(t('fin.addMoney')) + '</button></form>' +
          '<div class="actions"><button class="btn ghost small" data-fin="delgoal" data-id="' + esc(g.id) + '">' + esc(t('common.delete')) + '</button></div>' +
          '</section>';
      }).join('');
    } else {
      html += '<section class="card">' + ctx.empty(t('fin.noGoals'), t('fin.noGoalsNote')) + '</section>';
    }
    html += '<section class="card"><div class="card-h"><span class="dot d-purple"></span><h2>' + esc(t('fin.addGoal')) + '</h2></div>' +
      '<form class="fcard flat" id="goalForm">' +
      '<div class="field"><label for="glName">' + esc(t('fin.goalName')) + '</label><input class="input" id="glName" type="text" maxlength="40" autocomplete="off"></div>' +
      '<div class="field"><label for="glTarget">' + esc(t('fin.goalTarget')) + '</label><input class="input tnum" id="glTarget" type="text" inputmode="decimal" placeholder="0"></div>' +
      '<div class="err" id="glErr"></div>' +
      '<div class="actions"><button class="btn" type="submit">' + esc(t('fin.addGoal')) + '</button></div></form></section>';
    return html;
  }

  function viewReports() {
    var year = state.year || (state.month || thisMonth()).slice(0, 4);
    var months = [];
    for (var i = 0; i < 12; i++) months.push(year + '-' + pad2(i + 1));
    var rows = months.map(function (m) { return { m: m, t: totals(db.tx, m) }; });
    var max = 0;
    rows.forEach(function (r) { max = Math.max(max, r.t.income, r.t.expense); });
    var yTot = { income: 0, expense: 0 };
    rows.forEach(function (r) { yTot.income += r.t.income; yTot.expense += r.t.expense; });
    var catRows = [];
    for (var c = 0; c < 12; c++) {
      byCategory(db.tx, months[c], 'expense').forEach(function (x) {
        var found = null;
        for (var k = 0; k < catRows.length; k++) if (catRows[k].cat === x.cat) found = catRows[k];
        if (found) found.amount += x.amount;
        else catRows.push({ cat: x.cat, amount: x.amount });
      });
    }
    catRows.sort(function (a, b) { return b.amount - a.amount; });

    var chart = '<div class="fchart">' + rows.map(function (r) {
      var hi = max > 0 ? Math.round(r.t.income / max * 100) : 0;
      var he = max > 0 ? Math.round(r.t.expense / max * 100) : 0;
      return '<div class="fcol"><div class="fbars">' +
        (hi > 0 ? '<span class="bi" style="height:' + hi + '%"></span>' : '') +
        (he > 0 ? '<span class="be" style="height:' + he + '%"></span>' : '') + '</div>' +
        '<span class="fl">' + esc(shortMonth(r.m)) + '</span></div>';
    }).join('') + '</div>';

    return '<div class="viewhead"><button class="back" data-go="/finance" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('fin.reports')) + '</h1></div>' +
      '<div class="fnav"><button class="iconbtn sm" data-fin="year" data-dir="-1" aria-label="' + esc(t('fin.prevYear')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<b class="tnum">' + esc(year) + '</b>' +
      '<button class="iconbtn sm" data-fin="year" data-dir="1" aria-label="' + esc(t('fin.nextYear')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button></div>' +
      '<section class="card"><div class="stats fstats">' +
      '<div class="stat"><div class="k">' + esc(t('fin.yearIncome')) + '</div><div class="v tnum">' + esc(money(yTot.income)) + '</div></div>' +
      '<div class="stat"><div class="k">' + esc(t('fin.yearExpense')) + '</div><div class="v tnum">' + esc(money(yTot.expense)) + '</div></div>' +
      '<div class="stat"><div class="k">' + esc(t('fin.yearNet')) + '</div><div class="v tnum ' + (yTot.income - yTot.expense < 0 ? 'neg' : '') + '">' + esc(money(yTot.income - yTot.expense)) + '</div></div>' +
      '</div>' +
      (max > 0 ? chart + '<div class="flegend"><span class="lg in">' + esc(t('fin.income')) + '</span><span class="lg out">' + esc(t('fin.expense')) + '</span></div>'
        : ctx.empty(t('fin.noYearData'), t('fin.noYearDataNote'))) +
      '</section>' +
      (catRows.length ? '<section class="card"><div class="card-h"><span class="dot d-orange"></span><h2>' + esc(t('fin.yearCats')) + '</h2></div>' +
        catRows.slice(0, 8).map(function (c) {
          var p = yTot.expense > 0 ? Math.round(c.amount / yTot.expense * 100) : 0;
          return '<div class="fcat"><div class="fkv"><span>' + esc(c.cat || t('fin.uncategorised')) + '</span>' +
            '<b class="tnum">' + esc(money(c.amount)) + ' \u00b7 ' + p + '%</b></div>' + bar(p, 'orange') + '</div>';
        }).join('') + '</section>' : '');
  }

  /* ---------------- routing ---------------- */
  async function view(path) {
    if (!cache.ready) await loadAll();
    var qi = path.indexOf('?');
    var params = new URLSearchParams(qi >= 0 ? path.slice(qi + 1) : '');
    var route = qi >= 0 ? path.slice(0, qi) : path;
    if (!state.month) state.month = thisMonth();
    if (route === '/finance' || route === '/tool/finance') return viewOverview();
    if (route === '/finance/add') return viewAdd(params);
    if (route === '/finance/tx') return viewList();
    if (route === '/finance/cats') return viewCategories();
    if (route === '/finance/budget') return viewBudget();
    if (route === '/finance/loans') return viewLoans();
    if (route === '/finance/goals') return viewGoals();
    if (route === '/finance/reports') return viewReports();
    return viewOverview();
  }

  /* ---------------- actions ---------------- */
  function amountOf(v) {
    var s = String(v || '').replace(/[^0-9.]/g, '');
    var n = Number(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }

  async function saveTx(fields) {
    var amt = amountOf(fields.amount);
    if (!(amt > 0)) throw new Error(t('fin.errAmount'));
    if (!fields.cat) throw new Error(t('fin.errCategory'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date)) throw new Error(t('fin.errDate'));
    var rec = {
      id: fields.id || uid('tx'),
      kind: 'tx',
      type: fields.type === 'income' ? 'income' : 'expense',
      amount: amt,
      cat: fields.cat,
      date: fields.date,
      mode: fields.mode || 'cash',
      note: String(fields.note || '').slice(0, 80)
    };
    await save(rec);
    var i;
    for (i = 0; i < db.tx.length; i++) if (db.tx[i].id === rec.id) { db.tx[i] = rec; recompute(); return rec; }
    db.tx.push(rec);
    recompute();
    return rec;
  }

  async function wire(path) {
    var qi = path.indexOf('?');
    var route = qi >= 0 ? path.slice(0, qi) : path;

    document.querySelectorAll('[data-fin]').forEach(function (el) {
      var act = el.getAttribute('data-fin');
      if (act === 'month') {
        el.onclick = function () {
          state.month = shiftMonth(state.month || thisMonth(), Number(el.getAttribute('data-dir')) || 0);
          recompute();
          ctx.rerender();
        };
      } else if (act === 'year') {
        el.onclick = function () {
          var y = Number((state.year || thisMonth().slice(0, 4))) + (Number(el.getAttribute('data-dir')) || 0);
          state.year = String(y);
          ctx.rerender();
        };
      } else if (act === 'filter') {
        el.onclick = function () { state.filter = el.getAttribute('data-f'); ctx.rerender(); };
      } else if (act === 'type') {
        el.onclick = function () {
          var ty = el.getAttribute('data-type');
          var hid = document.getElementById('txType');
          if (hid) hid.value = ty;
          document.querySelectorAll('.ftype-b').forEach(function (b) { b.classList.toggle('on', b === el); });
          var sel = document.getElementById('txCat');
          if (sel) {
            var list = cats(ty);
            sel.innerHTML = list.map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.name) + '</option>'; }).join('');
          }
        };
      } else if (act === 'edit') {
        el.onclick = function () { ctx.go('/finance/add?id=' + encodeURIComponent(el.getAttribute('data-id'))); };
      } else if (act === 'delcat') {
        el.onclick = async function () {
          var id = el.getAttribute('data-id');
          var cat = null;
          db.cat.forEach(function (c) { if (c.id === id) cat = c; });
          if (!cat) return;
          var used = db.tx.some(function (x) { return x.cat === cat.name && x.type === cat.type; });
          if (used) { ctx.toast(t('fin.catInUse')); return; }
          await C.store.remove(STORE, id);
          db.cat = db.cat.filter(function (c) { return c.id !== id; });
          ctx.rerender();
        };
      } else if (act === 'dellloan') {
        el.onclick = async function () {
          var id = el.getAttribute('data-id');
          await C.store.remove(STORE, id);
          db.loan = db.loan.filter(function (l) { return l.id !== id; });
          ctx.rerender();
        };
      } else if (act === 'delgoal') {
        el.onclick = async function () {
          var id = el.getAttribute('data-id');
          await C.store.remove(STORE, id);
          db.goal = db.goal.filter(function (g) { return g.id !== id; });
          ctx.rerender();
        };
      }
    });

    document.querySelectorAll('form[data-fin="addcat"]').forEach(function (f) {
      f.onsubmit = async function (e) {
        e.preventDefault();
        var input = f.querySelector('input[name="name"]');
        var name = String(input.value || '').trim().slice(0, 24);
        var type = f.getAttribute('data-type');
        if (!name) return;
        var exists = db.cat.some(function (c) { return c.type === type && c.name.toLowerCase() === name.toLowerCase(); });
        if (exists) { ctx.toast(t('fin.catExists')); return; }
        var rec = { id: uid('cat'), kind: 'cat', type: type, name: name };
        await save(rec);
        db.cat.push(rec);
        ctx.rerender();
      };
    });

    document.querySelectorAll('form[data-fin="payloan"]').forEach(function (f) {
      f.onsubmit = async function (e) {
        e.preventDefault();
        var id = f.getAttribute('data-id');
        var loan = null;
        db.loan.forEach(function (l) { if (l.id === id) loan = l; });
        if (!loan) return;
        var amt = amountOf(f.querySelector('input[name="amount"]').value);
        if (!(amt > 0)) { ctx.toast(t('fin.errAmount')); return; }
        loan.payments = (loan.payments || []).concat([{ date: todayISO(), amount: amt }]);
        await save(loan);
        ctx.rerender();
      };
    });

    document.querySelectorAll('form[data-fin="addsave"]').forEach(function (f) {
      f.onsubmit = async function (e) {
        e.preventDefault();
        var id = f.getAttribute('data-id');
        var goal = null;
        db.goal.forEach(function (g) { if (g.id === id) goal = g; });
        if (!goal) return;
        var amt = amountOf(f.querySelector('input[name="amount"]').value);
        if (!(amt > 0)) { ctx.toast(t('fin.errAmount')); return; }
        goal.saved = (Number(goal.saved) || 0) + amt;
        await save(goal);
        ctx.rerender();
      };
    });

    if (route === '/finance/add') {
      var form = document.getElementById('txForm');
      var prevType = (document.getElementById('txType') || {}).value;
      document.querySelectorAll('.ftype-b').forEach(function (b) {
        if (b.getAttribute('data-type') === prevType) b.classList.add('on');
      });
      if (form) form.onsubmit = async function (e) {
        e.preventDefault();
        var errEl = document.getElementById('txErr');
        if (errEl) errEl.textContent = '';
        var params = new URLSearchParams(path.indexOf('?') >= 0 ? path.slice(path.indexOf('?') + 1) : '');
        try {
          await saveTx({
            id: params.get('id') || '',
            type: (document.getElementById('txType') || {}).value,
            amount: (document.getElementById('txAmt') || {}).value,
            cat: (document.getElementById('txCat') || {}).value,
            date: (document.getElementById('txDate') || {}).value,
            mode: (document.getElementById('txMode') || {}).value,
            note: (document.getElementById('txNote') || {}).value
          });
          ctx.toast(t('common.saved'));
          ctx.go('/finance');
        } catch (err) {
          if (errEl) errEl.textContent = err.message;
        }
      };
      var del = document.getElementById('txDel');
      if (del) del.onclick = async function () {
        var params = new URLSearchParams(path.indexOf('?') >= 0 ? path.slice(path.indexOf('?') + 1) : '');
        var id = params.get('id');
        if (!id) return;
        await C.store.remove(STORE, id);
        db.tx = db.tx.filter(function (x) { return x.id !== id; });
        recompute();
        ctx.toast(t('fin.deleted'));
        ctx.go('/finance');
      };
    }

    if (route === '/finance/tx') {
      var s = document.getElementById('txSearch');
      if (s) {
        s.oninput = function () {
          state.q = s.value;
          var list = monthTransactions(state.month, state.filter, state.q);
          var host = document.querySelector('.flist');
          var note = document.querySelector('.note.tnum');
          if (note) {
            var tt = totals(list, '');
            note.textContent = t('fin.listTotals', { n: list.length, inc: money(tt.income), exp: money(tt.expense) });
          }
          if (host) host.innerHTML = list.length ? list.map(function (x) { return txRow(x); }).join('') : '';
        };
      }
    }

    if (route === '/finance/budget') {
      var bf = document.getElementById('budForm');
      if (bf) bf.onsubmit = async function (e) {
        e.preventDefault();
        var total = amountOf(document.getElementById('budTotal').value);
        var existing = budgetFor(state.month);
        if (!(total > 0)) { ctx.toast(t('fin.errAmount')); return; }
        var rec = { id: 'budget_' + state.month, kind: 'budget', month: state.month, total: total };
        await save(rec);
        if (existing) {
          db.budget = db.budget.map(function (b) { return b.month === state.month ? rec : b; });
        } else db.budget.push(rec);
        ctx.toast(t('common.saved'));
        ctx.rerender();
      };
      var bd = document.getElementById('budDel');
      if (bd) bd.onclick = async function () {
        await C.store.remove(STORE, 'budget_' + state.month);
        db.budget = db.budget.filter(function (b) { return b.month !== state.month; });
        ctx.rerender();
      };
    }

    if (route === '/finance/loans') {
      var lf = document.getElementById('loanForm');
      function preview() {
        var p = amountOf(document.getElementById('lnP').value);
        var r = amountOf(document.getElementById('lnR').value);
        var n = Math.round(amountOf(document.getElementById('lnN').value));
        var el = document.getElementById('lnPreview');
        if (!el) return;
        if (p > 0 && n > 0) {
          var per = emi(p, r, n);
          el.textContent = t('fin.emiPreview', { emi: money(per), total: money(per * n), interest: money(per * n - p) });
        } else el.textContent = t('fin.emiPreviewEmpty');
      }
      ['lnP', 'lnR', 'lnN'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.oninput = preview;
      });
      if (lf) lf.onsubmit = async function (e) {
        e.preventDefault();
        var name = String(document.getElementById('lnName').value || '').trim().slice(0, 40);
        var p = amountOf(document.getElementById('lnP').value);
        var r = amountOf(document.getElementById('lnR').value);
        var n = Math.round(amountOf(document.getElementById('lnN').value));
        var errEl = document.getElementById('lnErr');
        if (errEl) errEl.textContent = '';
        if (!name) { if (errEl) errEl.textContent = t('fin.errName'); return; }
        if (!(p > 0)) { if (errEl) errEl.textContent = t('fin.errAmount'); return; }
        if (!(n > 0)) { if (errEl) errEl.textContent = t('fin.errMonths'); return; }
        var rec = {
          id: uid('loan'), kind: 'loan', name: name,
          dir: document.getElementById('lnDir').value === 'lent' ? 'lent' : 'borrowed',
          principal: p, rate: r, months: n,
          start: document.getElementById('lnS').value || todayISO(),
          emi: emi(p, r, n), payments: []
        };
        await save(rec);
        db.loan.push(rec);
        ctx.toast(t('common.saved'));
        ctx.rerender();
      };
    }

    if (route === '/finance/goals') {
      var gf = document.getElementById('goalForm');
      if (gf) gf.onsubmit = async function (e) {
        e.preventDefault();
        var name = String(document.getElementById('glName').value || '').trim().slice(0, 40);
        var target = amountOf(document.getElementById('glTarget').value);
        var errEl = document.getElementById('glErr');
        if (errEl) errEl.textContent = '';
        if (!name) { if (errEl) errEl.textContent = t('fin.errName'); return; }
        if (!(target > 0)) { if (errEl) errEl.textContent = t('fin.errAmount'); return; }
        var rec = { id: uid('goal'), kind: 'goal', name: name, target: target, saved: 0 };
        await save(rec);
        db.goal.push(rec);
        ctx.toast(t('common.saved'));
        ctx.rerender();
      };
    }
  }

  /* ---------------- module surface ---------------- */
  var api = {
    init: function (c) { ctx = c; if (!state.month) state.month = thisMonth(); },
    view: view,
    wire: wire,
    refresh: async function () { await loadAll(); },
    summary: function () { return cache; },
    counts: function () { return { tx: db.tx.length, loans: db.loan.length, goals: db.goal.length }; },
    calc: { totals: totals, byCategory: byCategory, emi: emi, loanTotals: loanTotals, goalProgress: goalProgress, shiftMonth: shiftMonth, monthOf: monthOf }
  };

  global.YLP_FIN = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
