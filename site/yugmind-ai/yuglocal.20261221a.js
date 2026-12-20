/* YugMind AI: answers about his own records, on the phone, with exact arithmetic.
 *
 * One read-only reader owns access to the other tools' records. Nothing here writes
 * to them, and nothing here touches the Vault: the Vault keeps its records under its
 * own key and is deliberately not read. When a question needs data that is not
 * there, the answer says what is missing instead of guessing a figure.
 *
 * The arithmetic is copied from the screens themselves:
 *  - Finance (finance/app.20261215p.html bundle, stats function):
 *      account balances start at bankAccounts[].openingBalance (by name),
 *      income/expense move paymentMethod, transfer moves fromAccount/toAccount,
 *      cash = accounts named cash, bank = the rest,
 *      netWorth = availableMoney + totalActiveLend + totalInvestmentValue - totalActiveDebt.
 *  - Grocery (household page): sum of groceryItems[].price where date starts with the month.
 *  - Budget: budgets[].limit per category. Goal: goals[].targetAmount / currentAmount.
 *  - WorkTime (site/worktime-pro/index.html calendar + dashboard):
 *      perDay = gross / daysInMonth, otRate = (otBasis BASIC? basic : gross) / daysInMonth / floor(duty),
 *      payDays: P=1, HD=0.5, CL/EL/SL=1, H/WO=1 only if the previous day was paid,
 *      salary = round(payDays*perDay), otAmount = round(otHrs*otRate).
 */
(function () {
  "use strict";

  var FIN_KEY = "yug_finance_v2_data";
  var WT_KEY = "wtp_single_user_data";

  function lang() {
    try { return localStorage.getItem("yugmind-lang") || "en"; } catch (e) { return "en"; }
  }

  /* Labels in English and Hindi. Every answer is built from these, so a language
     switch never leaves a half-translated sentence. */
  var S = {
    calEmpty: ["Nothing is saved in the calendar yet.", "कैलेंडर में अभी कुछ सेव नहीं है।"],
    calNext: ["Coming up in the calendar:", "कैलेंडर में आगे:"],
    calNone: ["Nothing is saved in the calendar for {d}.", "{d} के लिए कैलेंडर में कुछ सेव नहीं है।"],
    calCount: ["{d} - {n} saved in the calendar:", "{d} - कैलेंडर में {n} प्रविष्टियाँ:"],
    calItem: ["- {v}", "- {v}"],
    conAsk: ["Which name should I look up?", "किस नाम से खोजूँ?"],
    conNone: ["No contact named {n} is saved.", "{n} नाम का कोई संपर्क सेव नहीं है।"],
    conFound: ["{n} - {v}", "{n} - {v}"],
    conMany: ["More than one match. Write the full name: {v}", "एक से ज़्यादा मिले। पूरा नाम लिखिए: {v}"],
    conNoPhone: ["no number saved", "नंबर सेव नहीं है"],
    diaNone: ["Nothing is saved in the diary yet.", "डायरी में अभी कुछ सेव नहीं है।"],
    diaHead: ["Diary - {n} entries saved. The newest:", "डायरी - {n} प्रविष्टियाँ सेव हैं। सबसे नई:"],
    diaItem: ["- {t} ({d})", "- {t} ({d})"],
    resNone: ["Nothing is saved in the Resume Builder yet.", "रिज़्यूमे बिल्डर में अभी कुछ सेव नहीं है।"],
    resHead: ["Resume Builder - saved:", "रिज़्यूमे बिल्डर - सेव है:"],
    resLine: ["- {v}", "- {v}"],
    finNoData: ["Finance Manager has no records saved yet, so I cannot work this out.", "Finance Manager mein abhi koi record save nahi hai, isliye main ye hisaab nahi kar sakta."],
    wtNoProfile: ["WorkTime Pro has no salary details saved yet, so I cannot work out duty, overtime or salary. Open WorkTime Pro and fill your salary details first.", "WorkTime Pro mein salary details save nahi hain, isliye duty, overtime aur salary nahi nikal sakta. Pehle WorkTime Pro kholkar salary details bhar dijiye."],
    netWorth: ["Your net worth is {v}.", "Aapki kul sampatti (net worth) {v} hai."],
    accounts: ["Accounts: {v} (cash {c}, bank {b})", "Accounts: {v} (cash {c}, bank {b})"],
    investments: ["Investments: {v}", "Nivesh (investments): {v}"],
    lent: ["Lent out: {v}", "Udhaar diya: {v}"],
    borrowed: ["Borrowed: {v}", "Udhaar liya: {v}"],
    netWorthHow: ["That is accounts plus investments plus what you lent, minus what you borrowed.", "Yani accounts + nivesh + udhaar diya - udhaar liya."],
    cashBal: ["You have {v} in cash.", "Aapke paas cash mein {v} hai."],
    allBal: ["Across all your accounts you have {v}.", "Aapke saare accounts milakar {v} hain."],
    acctBal: ["Your {a} balance is {v}.", "Aapka {a} balance {v} hai."],
    acctMissing: ["I cannot find an account called {a} in Finance Manager. Open Finance Manager and check the account name.", "Finance Manager mein {a} naam ka koi account nahi mila. Finance Manager kholkar account ka naam dekh lijiye."],
    income: ["Total income for {m} is {v}.", "{m} ki kul aay (income) {v} hai."],
    expense: ["Total expense for {m} is {v}.", "{m} ka kul kharcha {v} hai."],
    groceryNone: ["No grocery entries are recorded in Finance Manager for {m}, so there is nothing to add up. I will not guess a figure.", "{m} ke liye Finance Manager mein koi grocery entry nahi hai, isliye jodne ko kuch nahi. Main andaaza nahi lagaunga."],
    grocery: ["Grocery for {m} is {v}, across {n} entries.", "{m} ka grocery {v} hai, {n} entries mein."],
    budgetNone: ["No budget is set in Finance Manager yet, so I have no budget figure to show.", "Finance Manager mein abhi koi budget set nahi hai, isliye budget ka figure nahi hai."],
    budget: ["Your budget is {v}{c}.", "Aapka budget {v}{c} hai."],
    goalNone: ["No goal is set in Finance Manager yet, so there is nothing to measure against.", "Finance Manager mein abhi koi goal set nahi hai, isliye naapne ko kuch nahi."],
    goal: ["Your goal is {t}. You have {s}, so {l} is still to collect.", "Aapka goal {t} hai. Ab tak {s} hai, isliye {l} abhi jama karna baaki hai."],
    lend: ["You have {v} still to collect from people you lent to.", "Aapko udhaar diye hue paison mein se {v} abhi wasool karna baaki hai."],
    debt: ["You still have to repay {v} that you borrowed.", "Aapko liya hua udhaar {v} abhi chukana baaki hai."],
    mDuty: ["For {m}, WorkTime Pro shows:", "{m} ke liye WorkTime Pro ye dikhata hai:"],
    dutyDays: ["Duty days: {v} of {d}", "Duty din: {d} mein se {v}"],
    ot: ["Overtime: {v} hours", "Overtime: {v} ghante"],
    salary: ["Salary: {v}", "Salary: {v}"],
    otPay: ["Overtime pay: {v} (rate {r} per hour)", "Overtime ka paisa: {v} ({r} per ghanta)"],
    total: ["Total: {v}", "Kul: {v}"],
    dayHead: ["On {d} WorkTime Pro shows:", "{d} ko WorkTime Pro ye dikhata hai:"],
    dayStatus: ["Status: {v}", "Status: {v}"],
    dayShift1: ["Shift 1: {v}", "Shift 1: {v}"],
    dayShift2: ["Shift 2: {v}", "Shift 2: {v}"],
    dayLunch: ["Lunch deducted: {v}", "Lunch deduct: {v}"],
    dayOT: ["Overtime: {v} hours", "Overtime: {v} ghante"],
    dayNoTimes: ["Check-in and check-out times are not recorded for that day.", "Us din ke check-in aur check-out time record nahi hain."],
    dayEarn: ["At this month's rates that day comes to about {v} (worked out from your monthly salary and overtime rate).", "Is mahine ke rate se us din ka hisaab takreeban {v} banta hai (aapki monthly salary aur overtime rate se nikala gaya)."],
    dayNoEntry: ["I do not have a duty record for {d} in WorkTime Pro. Nothing is entered for that date yet.", "{d} ki koi duty entry WorkTime Pro mein nahi hai. Us tareekh ke liye kuch bhara nahi gaya."]
  };

  function L(key, vars) {
    var pair = S[key] || ["", ""];
    var text = lang() === "hi" ? pair[1] : pair[0];
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        text = text.split("{" + k + "}").join(vars[k]);
      });
    }
    return text;
  }

  function readJson(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }

  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }

  function monthOf(dateStr) {
    var s = typeof dateStr === "string" ? dateStr : "";
    return s.slice(0, 7);
  }

  function thisMonth() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2);
  }

  function rupees(n) {
    var v = Math.round(num(n));
    try { return "\u20b9" + new Intl.NumberFormat("en-IN").format(v); }
    catch (e) { return "\u20b9" + v; }
  }

  /* ---------------- Finance, exactly as the screen computes it ---------------- */
  function financeStats(data, monthKey) {
    var out = {
      netWorth: 0, availableMoney: 0, cashBalance: 0, bankBalance: 0,
      currentMonthIncome: 0, currentMonthExpense: 0, monthlyNetChange: 0,
      savingsRate: 0, totalActiveLend: 0, totalActiveDebt: 0,
      totalInvested: 0, totalInvestmentValue: 0, accountBalances: {}
    };
    if (!data || typeof data !== "object") return out;
    var r = monthKey || thisMonth();
    var bal = {};
    var accounts = Array.isArray(data.accounts) && data.accounts.length > 0 ? data.accounts : ["Cash"];
    var bank = Array.isArray(data.bankAccounts) ? data.bankAccounts : [];
    accounts.forEach(function (name) {
      var t = String(name || "Cash").trim();
      var found = bank.filter(function (b) {
        return b && String(b.name || "").toLowerCase() === t.toLowerCase();
      })[0];
      bal[t] = found && Number(found.openingBalance) || 0;
    });
    var txns = Array.isArray(data.mm_transactions) ? data.mm_transactions : [];
    txns.forEach(function (t) {
      if (!t) return;
      var amt = num(t.amount);
      if (t.type === "income") {
        var k1 = String(t.paymentMethod || "Cash");
        bal[k1] = (bal[k1] || 0) + amt;
      } else if (t.type === "expense") {
        var k2 = String(t.paymentMethod || "Cash");
        bal[k2] = (bal[k2] || 0) - amt;
      } else if (t.type === "transfer") {
        if (t.fromAccount) { var k3 = String(t.fromAccount); bal[k3] = (bal[k3] || 0) - amt; }
        if (t.toAccount) { var k4 = String(t.toAccount); bal[k4] = (bal[k4] || 0) + amt; }
      }
    });
    var cash = 0, bankSum = 0;
    Object.keys(bal).forEach(function (k) {
      var v = num(bal[k]);
      if (String(k).toLowerCase() === "cash") cash += v; else bankSum += v;
    });
    var available = cash + bankSum;
    var income = 0, expense = 0;
    txns.forEach(function (t) {
      if (!t || monthOf(t.date) !== r) return;
      var amt = num(t.amount);
      if (t.type === "income") income += amt;
      else if (t.type === "expense") expense += amt;
    });
    var lend = 0;
    var lendTx = Array.isArray(data.lendTransactions) ? data.lendTransactions : [];
    var lendAdd = Array.isArray(data.lendAdditions) ? data.lendAdditions : [];
    var repays = Array.isArray(data.repayments) ? data.repayments : [];
    lendTx.filter(function (x) { return x && x.status === "pending"; }).forEach(function (x) {
      var add = lendAdd.filter(function (a) { return a && a.loanId === x.id; })
        .reduce(function (s, a) { return s + num(a.amount); }, 0);
      var rep = repays.filter(function (a) { return a && a.loanId === x.id; })
        .reduce(function (s, a) { return s + num(a.amount); }, 0);
      lend += Math.max(0, num(x.amount) + add - rep);
    });
    var debt = 0;
    var borrowTx = Array.isArray(data.borrowTransactions) ? data.borrowTransactions : [];
    var borrowRep = Array.isArray(data.borrowRepayments) ? data.borrowRepayments : [];
    borrowTx.filter(function (x) { return x && x.status === "active"; }).forEach(function (x) {
      var rep = borrowRep.filter(function (a) { return a && a.borrowId === x.id; })
        .reduce(function (s, a) { return s + num(a.amount); }, 0);
      debt += Math.max(0, num(x.amount) - (num(x.paidAmount) || rep));
    });
    var invested = 0, invValue = 0;
    var ports = Array.isArray(data.portfolios) ? data.portfolios : [];
    var invs = Array.isArray(data.investments) ? data.investments : [];
    var wds = Array.isArray(data.withdrawals) ? data.withdrawals : [];
    ports.filter(function (x) { return x && x.status === "active"; }).forEach(function (x) {
      var inn = invs.filter(function (a) { return a && a.portfolioId === x.id; })
        .reduce(function (s, a) { return s + num(a.amount); }, 0);
      var outv = wds.filter(function (a) { return a && a.portfolioId === x.id; })
        .reduce(function (s, a) { return s + num(a.amount); }, 0);
      var net = Math.max(0, inn - outv);
      invested += net;
      if (typeof x.currentValue === "number" && isFinite(x.currentValue) && x.currentValue >= 0) invValue += x.currentValue;
      else invValue += net;
    });
    out.netWorth = available + lend + invValue - debt;
    out.availableMoney = available;
    out.cashBalance = cash;
    out.bankBalance = bankSum;
    out.currentMonthIncome = income;
    out.currentMonthExpense = expense;
    out.monthlyNetChange = income - expense;
    var rate = income > 0 ? (income - expense) / income * 100 : 0;
    out.savingsRate = isFinite(rate) ? Math.max(0, Math.min(100, rate)) : 0;
    out.totalActiveLend = lend;
    out.totalActiveDebt = debt;
    out.totalInvested = invested;
    out.totalInvestmentValue = invValue;
    out.accountBalances = bal;
    return out;
  }

  /* ---------------- WorkTime, exactly as its calendar and dashboard compute ---------------- */
  function workStats(data, monthKey) {
    var out = { monthKey: monthKey, payDays: 0, present: 0, absent: 0, leave: 0,
      otHrs: 0, gross: 0, basic: 0, duty: 0, perDay: 0, otRate: 0,
      salary: 0, otAmount: 0, total: 0, daysInMonth: 0 };
    if (!data || typeof data !== "object") return out;
    var prof = data.profile || {};
    var gross = num(prof.gross), basic = num(prof.basic), duty = num(prof.duty);
    out.gross = gross; out.basic = basic; out.duty = duty;
    var parts = String(monthKey || thisMonth()).split("-");
    var y = Number(parts[0]), m = Number(parts[1]);
    var daysInMonth = new Date(y, m, 0).getDate();
    out.daysInMonth = daysInMonth;
    var basis = prof.otBasis === "BASIC" ? basic : gross;
    var perDay = gross / daysInMonth;
    var effDuty = Math.floor(duty);
    var otRate = effDuty > 0 ? (basis / daysInMonth) / effDuty : 0;
    out.perDay = perDay; out.otRate = otRate;
    var att = data.attendance || {};
    var payDays = 0, otHrs = 0, present = 0, absent = 0, leave = 0;
    function prevPaid(dateKey) {
      var d = new Date(dateKey + "T00:00:00");
      d.setDate(d.getDate() - 1);
      var k = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
      var rec = att[k];
      if (!rec) return false;
      return rec.status === "P" || rec.status === "HD" || ["CL", "EL", "SL"].indexOf(rec.status) >= 0;
    }
    for (var d2 = 1; d2 <= daysInMonth; d2++) {
      var key = monthKey + "-" + ("0" + d2).slice(-2);
      var rec2 = att[key];
      if (!rec2) continue;
      otHrs += num(rec2.ot);
      if (rec2.status === "P" || rec2.status === "HD") {
        var val = rec2.status === "HD" ? 0.5 : 1;
        payDays += val; present += val;
      } else if (["CL", "EL", "SL"].indexOf(rec2.status) >= 0) {
        leave++; payDays++;
      } else if (rec2.status === "A") {
        absent++;
      } else if (rec2.status === "H" || rec2.status === "WO") {
        if (prevPaid(key)) payDays++;
      }
    }
    out.payDays = payDays; out.otHrs = otHrs; out.present = present;
    out.absent = absent; out.leave = leave;
    out.salary = Math.round(payDays * perDay);
    out.otAmount = Math.round(otHrs * otRate);
    out.total = out.salary + out.otAmount;
    return out;
  }

  /* ---------------- understanding the question ---------------- */
  function norm(text) {
    return String(text || "").toLowerCase()
      .replace(/[?!.,;:"']/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function has(t, words) {
    for (var i = 0; i < words.length; i++) {
      if (words[i] && t.indexOf(words[i]) >= 0) return true;
    }
    return false;
  }

  var W = {
    networth: ["net worth", "networth", "networt", "total wealth", "wealth", "kul sampatti",
      "sampatti", "total property", "property", "total assets", "sab milakar kitna",
      "total money i have", "mera total paisa", "kul daulat", "daulat", "total value of everything"],
    cash: ["cash", "nakit", "nakad"],
    balword: ["balance", "bacha", "kitna hai", "kitne hai", "how much", "batao", "bata do", "kitna"],
    income: ["income", "kamai", "aay", "earn", "aamdani", "credit", "kamaya"],
    expense: ["expense", "kharcha", "kharch", "spend", "kharche"],
    grocery: ["grocery", "groceries", "kirana", "rashan", "sabzi", "kirane"],
    duty: ["duty", "duties", "shift", "shifts", "attendance", "hazri", "check in", "check-in",
      "checkin", "check out", "check-out", "punch", "what time did i"],
    overtime: ["overtime", "over time", " ot", "ot "],
    salary: ["salary", "tankhwah", "tanakhwah", "vetan", "tankha"],
    calendar: ["calendar", "schedule", "events", "event", "appointment", "meeting", "program",
      "kya hai aaj", "aaj kya", "upcoming", "kaun sa kaam", "kaam kya hai", "कैलेंडर", "कार्यक्रम"],
    contact: ["contact", "contacts", "phone number", "mobile number", "ka number", "ka phone",
      "number of", "phone of", "संपर्क", "नंबर"],
    diary: ["diary", "journal", "day book", "dincharya", "डायरी", "diary me"],
    resume: ["resume", "cv", "biodata", "bio-data", "रिज़्यूमे", "बायोडाटा"],
    budget: ["budget"],
    goal: ["goal", "target", "lakshya"],
    lend: ["lent", "lend", "udhaar diya", "wasool", "to collect", "collect from", "receivable", "dene hain log"],
    debt: ["borrowed", "udhaar liya", "liya hua", "repay", "payable", "chukana"],
    month: ["this month", "is mahine", "is mahina", "current month", "mahine ka", "mahine mein", "mahine me", "month"]
  };

  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
    january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };

  function monthFromText(t) {
    var m = t.match(/\b(20\d{2})[-\/](0?[1-9]|1[0-2])\b/);
    if (m) return m[1] + "-" + ("0" + m[2]).slice(-2);
    m = t.match(/\b(0?[1-9]|1[0-2])[-\/](20\d{2})\b/);
    if (m) return m[2] + "-" + ("0" + m[1]).slice(-2);
    var names = Object.keys(MONTHS);
    for (var i = 0; i < names.length; i++) {
      var re = new RegExp("\\b" + names[i]);
      if (re.test(t)) {
        var y = t.match(/\b(20\d{2})\b/);
        return (y ? y[1] : String(new Date().getFullYear())) + "-" + ("0" + MONTHS[names[i]]).slice(-2);
      }
    }
    if (has(t, ["last month", "pichle mahine", "pichhle mahine"])) {
      var d = new Date(); d.setMonth(d.getMonth() - 1);
      return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2);
    }
    return thisMonth();
  }

  function dayFromText(t) {
    var m = t.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    if (m) return m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2);
    m = t.match(/\b(\d{1,2})[-\/](\d{1,2})[-\/](20\d{2})\b/);
    if (m) return m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
    m = t.match(/\b(\d{1,2})\s*(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*,?\s*(20\d{2})?\b/);
    if (m) {
      var mm = MONTHS[m[2]];
      var yy = m[3] || String(new Date().getFullYear());
      return yy + "-" + ("0" + mm).slice(-2) + "-" + ("0" + m[1]).slice(-2);
    }
    return null;
  }

  function accountFromText(t, data) {
    if (!data) return null;
    var list = [];
    (Array.isArray(data.accounts) ? data.accounts : []).forEach(function (a) { if (a) list.push(String(a)); });
    (Array.isArray(data.bankAccounts) ? data.bankAccounts : []).forEach(function (b) {
      if (b && b.name && list.indexOf(String(b.name)) < 0) list.push(String(b.name));
    });
    var found = null;
    list.forEach(function (name) {
      if (found) return;
      var n = String(name).toLowerCase().trim();
      if (!n || n === "cash") return;
      if (t.indexOf(n) >= 0) { found = name; return; }
      var words = n.split(/\s+/).filter(function (w) { return w.length >= 4; });
      for (var i = 0; i < words.length; i++) {
        if (t.indexOf(words[i]) >= 0) { found = name; return; }
      }
    });
    return found;
  }

  var STATUS = { P: "Present", A: "Absent", HD: "Half day", WO: "Weekly off", H: "Holiday",
    CL: "Casual leave", EL: "Earned leave", SL: "Sick leave" };

  /* ---------------- the answers ---------------- */
  function calList() {
    var a = readJson("yuglife_calendar");
    return Array.isArray(a) ? a.filter(function (e) { return e && e.date; }) : [];
  }
  function contactsList() {
    var a = readJson("yuglife_contacts");
    return Array.isArray(a) ? a.filter(function (e) { return e && (e.name || e.phone); }) : [];
  }
  function dayWord(t) {
    var d = dayFromText(t);
    if (d) return d;
    var now = new Date();
    function iso(x) { return x.getFullYear() + "-" + ("0" + (x.getMonth() + 1)).slice(-2) + "-" + ("0" + x.getDate()).slice(-2); }
    if (/\b(kal|tomorrow|agle din)\b/.test(t)) { now.setDate(now.getDate() + 1); return iso(now); }
    if (/\b(aaj|today|aj)\b/.test(t)) return iso(now);
    return null;
  }

  function answer(text) {
    var t = " " + norm(text) + " ";
    var fin = readJson(FIN_KEY);
    var wt = readJson(WT_KEY);
    var mk = monthFromText(t);

    /* calendar: what is saved for a day */
    if (has(t, W.calendar)) {
      var when = dayWord(t);
      var cal = calList();
      if (!when) {
        var up = cal.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); })
          .filter(function (e) { return String(e.date) >= new Date().toISOString().slice(0, 10); }).slice(0, 5);
        if (!up.length) return L("calEmpty");
        return [L("calNext")].concat(up.map(function (e) { return L("calItem", { d: e.date, v: String(e.text || "").slice(0, 80) }); })).join("\n");
      }
      var day_events = cal.filter(function (e) { return String(e.date) === when; });
      if (!day_events.length) return L("calNone", { d: when });
      return [L("calCount", { d: when, n: day_events.length })]
        .concat(day_events.map(function (e) { return L("calItem", { d: when, v: String(e.text || "").slice(0, 120) }); })).join("\n");
    }

    /* contacts: a saved phone number */
    if (has(t, W.contact)) {
      var all = contactsList();
      var q = String(text || "").toLowerCase()
        .replace(/[?.,!]/g, " ")
        .replace(/\b(contacts?|ka|ki|ke|number|phone|mobile|no|kya|hai|hain|batao|bata|do|de|dijiye|of|the|is|what|kaun|kis|kiska|संपर्क|नंबर|क्या|है|बताओ|किस)\b/g, " ")
        .replace(/\s+/g, " ").trim();
      if (!q) return L("conAsk");
      var hits = all.filter(function (c) { return String(c.name || "").toLowerCase().indexOf(q) >= 0; });
      if (!hits.length) return L("conNone", { n: q });
      if (hits.length === 1) return L("conFound", { n: String(hits[0].name || q), v: String(hits[0].phone || L("conNoPhone")) });
      return L("conMany", { v: hits.slice(0, 4).map(function (c) { return String(c.name || "") + " - " + String(c.phone || ""); }).join(", ") });
    }

    /* one day's duty record */
    var day = dayFromText(t);
    if (day && (has(t, W.duty) || has(t, W.overtime) || has(t, W.salary) || has(t, W.balword))) {
      var att = (wt && wt.attendance) || {};
      var rec = att[day];
      if (!rec) return L("dayNoEntry", { d: day });
      var ws = workStats(wt, day.slice(0, 7));
      var lines = [L("dayHead", { d: day })];
      lines.push(L("dayStatus", { v: STATUS[rec.status] || rec.status }));
      if (rec.in1 || rec.out1) lines.push(L("dayShift1", { v: (rec.in1 || "--") + " - " + (rec.out1 || "--") }));
      if (rec.in2 || rec.out2) lines.push(L("dayShift2", { v: (rec.in2 || "--") + " - " + (rec.out2 || "--") }));
      if (rec.in1 || rec.out1 || rec.in2 || rec.out2) lines.push(L("dayLunch", { v: rec.lunch ? "yes" : "no" }));
      else lines.push(L("dayNoTimes"));
      lines.push(L("dayOT", { v: num(rec.ot) }));
      var dayPay = (rec.status === "P" ? ws.perDay : rec.status === "HD" ? ws.perDay / 2 : 0) + num(rec.ot) * ws.otRate;
      if (dayPay > 0) lines.push(L("dayEarn", { v: rupees(dayPay) }));
      return lines.join("\n");
    }

    /* diary: what is written, newest first */
    if (has(t, W.diary)) {
      var de = readJson("empty_diary_entries");
      de = Array.isArray(de) ? de.filter(function (e) { return e && (e.title || e.content); }) : [];
      if (!de.length) return L("diaNone");
      de.sort(function (a, b) { return Number(b.id || 0) - Number(a.id || 0); });
      return [L("diaHead", { n: de.length })].concat(de.slice(0, 3).map(function (e) {
        return L("diaItem", { t: String(e.title || e.content || "").slice(0, 70), d: String(e.date || "") });
      })).join("\n");
    }

    /* resume builder: what is saved there */
    if (has(t, W.resume)) {
      var rs = readJson("yugtools.resumeStudio.v1");
      if (!rs || typeof rs !== "object") return L("resNone");
      var prof = rs.profile || rs.personal || rs;
      var bits = [];
      ["name", "fullName", "role", "title", "designation", "email", "phone"].forEach(function (k) {
        if (prof && prof[k]) bits.push(String(prof[k]));
      });
      if (!bits.length) return L("resNone");
      return L("resHead") + "\n" + L("resLine", { v: bits.join(", ").slice(0, 160) });
    }

    /* duty, overtime, salary for a month */
    if (has(t, W.duty) || has(t, W.overtime) || has(t, W.salary)) {
      if (!wt || !wt.profile) return L("wtNoProfile");
      var s2 = workStats(wt, mk);
      return [
        L("mDuty", { m: mk }),
        L("dutyDays", { v: s2.payDays, d: s2.daysInMonth }),
        L("ot", { v: s2.otHrs }),
        L("salary", { v: rupees(s2.salary) }),
        L("otPay", { v: rupees(s2.otAmount), r: rupees(s2.otRate) }),
        L("total", { v: rupees(s2.total) })
      ].join("\n");
    }

    /* net worth */
    if (has(t, W.networth)) {
      if (!fin) return L("finNoData");
      var f = financeStats(fin, mk);
      return [
        L("netWorth", { v: rupees(f.netWorth) }),
        L("accounts", { v: rupees(f.availableMoney), c: rupees(f.cashBalance), b: rupees(f.bankBalance) }),
        L("investments", { v: rupees(f.totalInvestmentValue) }),
        L("lent", { v: rupees(f.totalActiveLend) }),
        L("borrowed", { v: rupees(f.totalActiveDebt) }),
        L("netWorthHow")
      ].join("\n");
    }

    /* money still to collect / still to repay */
    if (has(t, W.lend)) {
      if (!fin) return L("finNoData");
      return L("lend", { v: rupees(financeStats(fin, mk).totalActiveLend) });
    }
    if (has(t, W.debt)) {
      if (!fin) return L("finNoData");
      return L("debt", { v: rupees(financeStats(fin, mk).totalActiveDebt) });
    }

    /* a named account, then cash */
    var acct = accountFromText(t, fin);
    if (acct) {
      var fa = financeStats(fin, mk);
      var key = null;
      Object.keys(fa.accountBalances).forEach(function (k) {
        if (String(k).toLowerCase() === String(acct).toLowerCase()) key = k;
      });
      if (key === null) return L("acctMissing", { a: acct });
      return L("acctBal", { a: key, v: rupees(fa.accountBalances[key]) });
    }
    if (has(t, W.cash) && has(t, W.balword)) {
      if (!fin) return L("finNoData");
      return L("cashBal", { v: rupees(financeStats(fin, mk).cashBalance) });
    }

    /* income and expense */
    if (has(t, W.income) && !has(t, W.expense)) {
      if (!fin) return L("finNoData");
      return L("income", { m: mk, v: rupees(financeStats(fin, mk).currentMonthIncome) });
    }
    if (has(t, W.expense) && !has(t, W.grocery)) {
      if (!fin) return L("finNoData");
      return L("expense", { m: mk, v: rupees(financeStats(fin, mk).currentMonthExpense) });
    }

    /* grocery, exactly as the household page adds it up */
    if (has(t, W.grocery)) {
      if (!fin) return L("finNoData");
      var items = (Array.isArray(fin.groceryItems) ? fin.groceryItems
        : (fin.household && Array.isArray(fin.household.grocery) ? fin.household.grocery : []));
      var total = 0, count = 0;
      items.forEach(function (x) {
        if (!x || monthOf(x.date) !== mk) return;
        total += num(x.price); count++;
      });
      if (count === 0) return L("groceryNone", { m: mk });
      return L("grocery", { m: mk, v: rupees(total), n: count });
    }

    /* a bare "what is my balance" means the total across accounts */
    if (has(t, ["balance", "kitna paisa", "how much money do i have", "total money"])) {
      if (!fin) return L("finNoData");
      return L("allBal", { v: rupees(financeStats(fin, mk).availableMoney) });
    }

    /* budget */
    if (has(t, W.budget)) {
      if (!fin || !Array.isArray(fin.budgets) || fin.budgets.length === 0) return L("budgetNone");
      var b = fin.budgets[0];
      return L("budget", { v: rupees(b.limit), c: b.category ? " (" + b.category + ")" : "" });
    }

    /* goal */
    if (has(t, W.goal)) {
      if (!fin || !Array.isArray(fin.goals) || fin.goals.length === 0) return L("goalNone");
      var g = fin.goals[0];
      var target = num(g.targetAmount);
      var saved = num(g.currentAmount);
      return L("goal", { t: rupees(target), s: rupees(saved), l: rupees(Math.max(0, target - saved)) });
    }

    return null;
  }

  window.YugLocal = {
    answer: answer,
    financeStats: financeStats,
    workStats: workStats,
    FIN_KEY: FIN_KEY,
    WT_KEY: WT_KEY
  };
})();
