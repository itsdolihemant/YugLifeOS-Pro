!function() {
    "use strict";
    var t = window.YugCore, e = window.YLP_I18N, a = window.YLP_FIN, n = window.YLP_VAULT, i = window.YLP_UTIL, s = window.YLP_RESUME, o = window.YLP_HEALTH;
    function r(t, a) {
        return e.t(t, a);
    }
    function l() {
        return [ r("date.question0"), r("date.question1"), r("date.question2"), r("date.question3") ];
    }
    var c, d = {
        finMigrated: !1,
        settings: null,
        route: "/home",
        hiddenAt: 0,
        lockedView: "unlock"
    };
    function u(t, e) {
        return (e || document).querySelector(t);
    }
    function p(t, e) {
        return Array.prototype.slice.call((e || document).querySelectorAll(t));
    }
    function h(t) {
        return String(null == t ? "" : t).replace(/[&<>"']/g, function(t) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[t];
        });
    }
    function v(t) {
        return (t < 10 ? "0" : "") + t;
    }
    function m(t) {
        var e = u("#toast");
        e && (e.textContent = t, e.classList.add("on"), clearTimeout(c), c = setTimeout(function() {
            e.classList.remove("on");
        }, 2800));
    }
    function g(t) {
        var a = d.settings && d.settings.currency || "INR";
        try {
            return new Intl.NumberFormat("hi" === e.get() ? "hi-IN" : "en-IN", {
                style: "currency",
                currency: a,
                maximumFractionDigits: 0
            }).format(Number(t) || 0);
        } catch (e) {
            return a + " " + (Number(t) || 0);
        }
    }
    function f(t, e) {
        var a;
        if ("dark" === t || "light" === t) a = t; else try {
            a = "dark" === localStorage.getItem("ylp_theme") ? "dark" : "light";
        } catch (t) {
            a = "light";
        }
        document.documentElement.setAttribute("data-theme", a);
        try {
            localStorage.setItem("ylp_theme", a);
        } catch (t) {}
        var n = document.querySelector('meta[name="theme-color"]');
        n && n.setAttribute("content", "dark" === a ? "#0d1520" : "#2563eb"), ce({
            type: "ylp-theme",
            theme: a
        });
        var i = u("#themeBtn");
        if (i) {
            i.setAttribute("role", "switch"), i.setAttribute("aria-checked", "dark" === a ? "true" : "false");
            var s = E("extra.dark", "Dark mode");
            i.setAttribute("aria-label", s), i.setAttribute("title", s);
            var o = u("#themeRowLabel");
            o && (o.textContent = s);
        }
        e && m(r("theme.saved"));
    }
    async function b() {
        var e = "dark" === ("dark" === document.documentElement.getAttribute("data-theme") ? "dark" : "light") ? "light" : "dark";
        f(e, !0), t.lock.isUnlocked() && d.settings && (d.settings = await t.settings.save(Object.assign({}, d.settings, {
            theme: e
        })), "/settings/general" === d.route && ge());
    }
    function y(t) {
        var a = e.set(t);
        try {
            localStorage.setItem("ylp_lang", a);
        } catch (t) {}
        try {
            fe();
        } catch (t) {}
        return ce({
            type: "ylp-lang",
            lang: a
        }), a;
    }
    function k() {
        return String(location.hash || "").replace(/^#/, "") || "/home";
    }
    function w(t) {
        k() !== t ? location.hash = t : ge();
    }
    function x() {
        return u("#lock");
    }
    function S(t) {
        d.lockedView = t || "unlock";
        try { if (!t || "unlock" === t || "unlock" === d.lockedView) openBioUnlock(); } catch (e) {}
        var e = x();
        e && (e.classList.add("on"), document.body.style.overflow = "hidden", P());
    }
    function A() {
        return '<select class="langpick" id="lockLang" aria-label="' + r("general.language") + '">' + e.locales.filter(function(t) {
            return "ready" === t.status;
        }).map(function(t) {
            return '<option value="' + t.code + '"' + (t.code === e.get() ? " selected" : "") + ">" + h(t.native) + "</option>";
        }).join("") + "</select>";
    }
    function M() {
        return '<div class="lock-brand"><span class="mark">Y</span><div><b>' + r("app.name") + "</b><span>" + r("app.pro") + '</span></div><span class="spacer"></span>' + A() + "</div>";
    }
    function P() {
        var a = x();
        if (a) {
            if ("setup" === d.lockedView) return a.innerHTML = '<div class="lock-card" id="lockCard"></div>', void D(1);
            if ("forgot" === d.lockedView) return a.innerHTML = '<div class="lock-card">' + M() + '<div class="step">' + r("lock.forgotStep") + "</div><h2>" + r("lock.forgotTitle") + '</h2><p class="sub">' + r("lock.forgotSub") + '</p><div class="field"><label for="faAns">' + r("lock.answer") + '</label><input class="input" id="faAns" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></div><div class="err" id="faErr"></div><div class="actions"><button class="btn" id="faGo">' + r("common.continue") + '</button><button class="btn ghost" id="faBack">' + r("common.back") + '</button></div><div class="foot"><button class="linkbtn" id="faErase">' + r("lock.eraseLost") + "</button></div></div>", u("#faBack").onclick = function() {
                d.lockedView = "unlock", P();
            }, u("#faErase").onclick = L, u("#faGo").onclick = async function() {
                await t.lock.verifyAnswer(u("#faAns").value) ? function() {
                    var a = x();
                    a.innerHTML = '<div class="lock-card">' + M() + '<div class="step">' + r("lock.forgotStep") + "</div><h2>" + r("lock.recoveryEnter") + '</h2><p class="sub">' + r("lock.recoveryEnterSub") + '</p><div class="field"><label for="rcIn">' + r("lock.recoveryLabel") + '</label><input class="input" id="rcIn" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></div><div class="err" id="rcErr"></div><div class="actions"><button class="btn" id="rcGo">' + r("common.continue") + '</button><button class="btn ghost" id="rcBack">' + r("common.back") + "</button></div></div>", u("#rcBack").onclick = function() {
                        d.lockedView = "forgot", P();
                    }, u("#rcGo").onclick = async function() {
                        try {
                            await t.lock.unlockWithRecovery(u("#rcIn").value), function() {
                                var a = x();
                                a.innerHTML = '<div class="lock-card">' + M() + '<div class="step">' + r("lock.answerProof") + "</div><h2>" + r("lock.newPassword") + '</h2><p class="sub">' + r("lock.newPasswordSub") + '</p><div class="field"><label for="np1">' + r("security.new") + '</label><input class="input pin" id="np1" type="password" inputmode="numeric" maxlength="16"></div><div class="field"><label for="np2">' + r("lock.repeat") + '</label><input class="input pin" id="np2" type="password" inputmode="numeric" maxlength="16"></div><div class="err" id="npErr"></div><div class="actions"><button class="btn" id="npGo">' + r("lock.saveOpen") + "</button></div></div>", u("#npGo").onclick = async function() {
                                    var a = u("#np1").value, n = u("#np2").value;
                                    if (t.util.validPin(a)) if (a === n) try {
                                        await t.lock.rewrapForNewPin(a), await T();
                                    } catch (t) {
                                        u("#npErr").textContent = e.errorText(t);
                                    } else u("#npErr").textContent = r("security.mismatch"); else u("#npErr").textContent = r("security.pinRule");
                                };
                            }();
                        } catch (t) {
                            u("#rcErr").textContent = e.errorText(t);
                        }
                    }, setTimeout(function() {
                        var t = u("#rcIn");
                        t && t.focus();
                    }, 80);
                }() : u("#faErr").textContent = r("lock.answerMismatch");
            }, u("#faAns").addEventListener("keydown", function(t) {
                "Enter" === t.key && u("#faGo").click();
            }), void setTimeout(function() {
                var t = u("#faAns");
                t && t.focus();
            }, 80);
            a.innerHTML = '<div class="lock-card">' + M() + '<div class="step">' + r("lock.locked") + "</div><h2>" + r("lock.enterPassword") + '</h2><p class="sub">' + r("lock.sub") + '</p><div class="field"><label for="lkPin" class="sr">' + r("lock.password") + '</label><input class="input pin" id="lkPin" type="password" inputmode="numeric" autocomplete="off" maxlength="16" placeholder="••••••"></div><div class="err" id="lkErr"></div><div class="actions"><button class="btn" id="lkGo">' + r("common.open") + '</button></div><div class="foot"><button class="linkbtn" id="lkForgot">' + r("lock.forgot") + "</button></div></div>";
            var n = u("#lkPin");
            u("#lkGo").onclick = async function() {
                if (n.value) {
                    u("#lkGo").disabled = !0, u("#lkGo").textContent = r("common.checking");
                    try {
                        await t.lock.unlock(n.value), await T(), await sealBioKey();
                    } catch (t) {
                        u("#lkErr").textContent = e.errorText(t), n.value = "", n.focus();
                    } finally {
                        var a = u("#lkGo");
                        a && (a.disabled = !1, a.textContent = r("common.open"));
                    }
                } else u("#lkErr").textContent = r("lock.enterPasswordError");
            }, n.addEventListener("keydown", function(t) {
                "Enter" === t.key && u("#lkGo").click();
            }), u("#lkForgot").onclick = function() {
                d.lockedView = "forgot", P();
            }, setTimeout(function() {
                n.focus();
            }, 80);
        }
    }
    var C = {
        pin: "",
        question: 0,
        answer: "",
        code: ""
    };
    function D(a) {
        var n = u("#lockCard");
        if (n) {
            if (1 === a) return n.innerHTML = M() + '<div class="step">' + r("lock.setup1") + "</div><h2>" + r("lock.setTitle") + '</h2><p class="sub">' + r("lock.setSub") + '</p><div class="field"><label for="suPin">' + r("lock.password") + '</label><input class="input pin" id="suPin" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div><div class="field"><label for="suPin2">' + r("lock.repeat") + '</label><input class="input pin" id="suPin2" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div><div class="err" id="suErr"></div><div class="actions"><button class="btn" id="suGo">' + r("common.continue") + "</button></div>", u("#suGo").onclick = function() {
                var e = u("#suPin").value, a = u("#suPin2").value;
                t.util.validPin(e) ? e === a ? (C.pin = e, D(2)) : u("#suErr").textContent = r("security.mismatch") : u("#suErr").textContent = r("security.pinRule");
            }, u("#suPin2").addEventListener("keydown", function(t) {
                "Enter" === t.key && u("#suGo").click();
            }), void setTimeout(function() {
                var t = u("#suPin");
                t && t.focus();
            }, 80);
            if (2 === a) return n.innerHTML = M() + '<div class="step">' + r("lock.setup2") + "</div><h2>" + r("lock.questionTitle") + '</h2><p class="sub">' + r("lock.questionSub") + '</p><div class="field"><label for="suQ">' + r("lock.question") + '</label><select class="select" id="suQ">' + l().map(function(t, e) {
                return '<option value="' + e + '">' + h(t) + "</option>";
            }).join("") + '</select></div><div class="field"><label for="suA">' + r("lock.answer") + '</label><input class="input" id="suA" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="hint">' + r("lock.answerHint") + '</div></div><div class="err" id="suErr"></div><div class="actions"><button class="btn" id="suGo">' + r("common.continue") + '</button><button class="btn ghost" id="suBack">' + r("common.back") + "</button></div>", u("#suBack").onclick = function() {
                D(1);
            }, u("#suGo").onclick = function() {
                var e = u("#suA").value;
                t.util.normAnswer(e) ? (C.question = Number(u("#suQ").value) || 0, C.answer = e, D(3)) : u("#suErr").textContent = r("lock.answerEmpty");
            }, void setTimeout(function() {
                var t = u("#suA");
                t && t.focus();
            }, 80);
            n.innerHTML = M() + '<div class="step">' + r("lock.setup3") + "</div><h2>" + r("lock.recoveryTitle") + '</h2><p class="sub">' + r("lock.recoverySub") + '</p><div class="codebox" id="rcBox">' + r("lock.recoverySaving") + '</div><div class="actions"><button class="btn ghost small" id="rcCopy">' + r("common.copy") + '</button><button class="btn ghost small" id="rcDown">' + r("common.download") + '</button></div><div class="field" style="margin-top:14px"><label style="display:flex;gap:10px;align-items:flex-start;font-weight:500"><input type="checkbox" id="rcSaved" style="width:20px;height:20px;margin-top:2px"> <span>' + r("lock.recoverySaved") + '</span></label></div><div class="err" id="suErr"></div><div class="actions"><button class="btn" id="suGo" disabled>' + r("lock.openApp") + "</button></div>", t.lock.setup({
                pin: C.pin,
                pin2: C.pin,
                question: C.question,
                answer: C.answer
            }).then(function(t) {
                C.code = t.recoveryCode, u("#rcBox").textContent = t.recoveryCode, u("#rcCopy").onclick = function() {
                    navigator.clipboard.writeText(t.recoveryCode).then(function() {
                        m(r("common.copied"));
                    }, function() {
                        m(r("common.copyFailed"));
                    });
                }, u("#rcDown").onclick = function() {
                    var e = new Blob([ r("app.name") + " — " + r("lock.recoveryLabel") + "\n\n" + t.recoveryCode + "\n\n" + (new Date).toISOString() + "\n" ], {
                        type: "text/plain"
                    }), a = document.createElement("a");
                    a.href = URL.createObjectURL(e);
                    var rkN = "yuglife-recovery-key.txt", rkSaved = false, rkBridge = !!(window.YugNative && window.YugNative.call);
                    try {
                        if (rkBridge) {
                            var rkText = r("app.name") + " - " + r("lock.recoveryLabel") + "\n\n" + t.recoveryCode + "\n";
                            var rkRes = JSON.parse(window.YugNative.call("saveBackup", JSON.stringify({ name: rkN, text: rkText })) || "{}");
                            if (rkRes && rkRes.saved && rkRes.verified) { rkSaved = true; try { localStorage.setItem("ylpLastBackup", JSON.stringify(rkRes)); } catch (e9) {} m(rkRes.folder + "/" + rkRes.name + " (" + rkRes.bytes + " bytes)"); }
                            else { m(r("x.the.backup.could.not") + " (" + ((rkRes && rkRes.why) || "not confirmed") + ")"); }
                        }
                    } catch (e8) { m(r("x.the.backup.could.not") + " (" + e8 + ")"); }
                    if (!rkSaved && !rkBridge) { document.body.appendChild(a), a.click(), a.remove(), setTimeout(function() {
                        URL.revokeObjectURL(a.href);
                    }, 2e3); }
                };
                var e = u("#rcSaved"), a = u("#suGo");
                e.onchange = function() {
                    a.disabled = !e.checked;
                }, a.onclick = async function() {
                    await T();
                };
            }).catch(function(t) {
                u("#rcBox").textContent = "—", u("#suErr").textContent = e.errorText(t);
            });
        }
    }
    function L() {
        x().innerHTML = '<div class="lock-card">' + M() + '<div class="step">' + r("security.danger") + "</div><h2>" + r("lock.eraseTitle") + '</h2><p class="sub">' + r("lock.eraseSub") + '</p><div class="field"><label for="erIn">' + r("lock.eraseConfirm") + '</label><input class="input" id="erIn" type="text" autocomplete="off"></div><div class="err" id="erErr"></div><div class="actions"><button class="btn danger" id="erGo">' + r("lock.eraseBtn") + '</button><button class="btn ghost" id="erBack">' + r("common.cancel") + "</button></div></div>", u("#erBack").onclick = function() {
            d.lockedView = "unlock", P();
        }, u("#erGo").onclick = async function() {
            "ERASE" === u("#erIn").value.trim().toUpperCase() ? (await t.lock.eraseEverything(), d.settings = Object.assign({}, t.settings.defaults), d.lockedView = "setup", P()) : u("#erErr").textContent = r("lock.eraseType");
        };
    }
    async function T() {
        var o;
        (o = x()) && o.classList.remove("on"), document.body.style.overflow = "", d.settings = await t.settings.load();
        var r = d.langPicked || d.settings.lang || e.get();
        if (y(r), d.settings.lang !== r) try {
            d.settings = await t.settings.save(Object.assign({}, d.settings, {
                lang: r
            }));
        } catch (t) {}
        if (f(d.settings.theme), a && a.refresh) try {
            await a.refresh();
        } catch (t) {}
        if (n && n.refresh) try {
            await n.refresh();
        } catch (t) {}
        if (i && i.refresh) try {
            await i.refresh();
        } catch (t) {}
        if (s && s.refresh) try {
            await s.refresh();
        } catch (t) {}
        var l = String(d.settings && d.settings.landing || "home"), c = k();
        "home" === l || "/home" !== c && "/" !== c && "" !== c ? ge() : w("/" + l);
    }
    function N(t, a) {
        return "hi" === e.get() ? a : t;
    }
    function E(t, a, n) {
        var i = e.dict[e.get()];
        return i && Object.prototype.hasOwnProperty.call(i, t) ? r(t, n) : a;
    }
    function O(t, e, a, n, i, s) {
        for (var o = function(t, e) {
            if (!e) return null;
            var a = (t - e) / e * 100;
            return isFinite(a) ? Math.round(10 * a) / 10 : null;
        }(i, s), l = !1, c = 0; c < n.length; c++) n[c] > 0 && (l = !0);
        return '<section class="hcard glow t-' + ("in" === t ? "g" : "r") + ' h-center"><div class="hrow"><span class="hchip" aria-hidden="true">' + ("in" === t ? "💰" : "🧾") + '</span><span class="hlabel">' + h(e) + '</span>' + ("in" === t ? eyeBtn("in") : "") + '</div><b class="hamt tnum">' + h(privTxt(a, t)) + '</b><div class="hfoot">' + (null === o ? '<span class="hsub">' + h(r("x.nothing.to.compare.yet")) + "</span>" : '<span class="hdelta">' + (o >= 0 ? "↑" : "↓") + " " + Math.abs(o) + "%</span>") + (l && null !== o ? function(t) {
            for (var e = Math.max.apply(null, t.concat([ 1 ])), a = '<span class="hbars" aria-hidden="true">', n = 0; n < t.length; n++) a += '<i style="height:' + Math.max(8, Math.round(t[n] / e * 100)) + '%"></i>';
            return a + "</span>";
        }(n) : "") + "</div></section>";
    }
    function F(t, e, a, n, i, s, o) {
        return '<section class="hcard glow t-' + t + (s ? " h-center" : "") + '"><div class="hrow"><span class="hchip" aria-hidden="true">' + e + '</span><span class="hlabel">' + h(a) + '</span>' + (o ? eyeBtn(o) : "") + '</div><b class="hbig tnum">' + h(n) + '</b><span class="hsub">' + h(i) + "</span></section>";
    }
    function I(t) {
        return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
    }
    function _(t) {
        var e = [], a = d.settings || {}, n = String(a.birthday || "");
        n.length >= 10 && n.slice(5) === t.slice(5) && e.push({
            en: "Your birthday",
            hi: "आपका जन्मदिन"
        });
        for (var i = (window.YPANCHANG && window.YPANCHANG.days || {})[t] || [], s = 0; s < i.length; s++) {
            var o = String(i[s].kind || "");
            "purnima" !== o && "amavasya" !== o && e.push(i[s]);
        }
        return e;
    }
    function Y(t) {
        return t.getDate() + " " + r("x.mon." + t.getMonth());
    }
    function H() {
        var t, e, a = oe(), n = (a && a.goals || []).filter(function(t) {
            return t && !1 !== t.enabled;
        }), i = n[0], s = 0, o = r("x.financial.goal"), l = r("x.not.set");
        if (i) {
            var c = Number(i.targetAmount) || 0, d = q(a), u = Number(i.currentAmount) || 0;
            "Net Worth" === i.category ? u = Math.max(0, d.netWorth) : "Savings" === i.category ? u = Math.max(0, d.availableMoney) : "Investment" === i.category && (u = Math.max(0, d.totalInvestmentValue)), s = c > 0 ? Math.max(0, Math.min(100, Math.round(u / c * 1e3) / 10)) : 0, o = i.title || i.name || r("x.goal"), e = i.category || i.type, l = {
                savings: r("x.savings"),
                investment: r("x.investment"),
                purchase: r("x.purchase"),
                travel: r("x.travel"),
                education: r("x.education"),
                emergency: r("x.emergency"),
                "net worth": r("x.net.worth"),
                retirement: r("x.retirement"),
                debt: r("x.debt"),
                other: r("x.other")
            }[String(e || "").toLowerCase()] || r("x.financial.goal"), t = r("x.dyn.saved.of", {
                saved: u.toLocaleString("en-IN"),
                target: c.toLocaleString("en-IN")
            });
        } else t = r("x.unlock.finance.manager.to");
        var p = 2 * Math.PI * 58, v = s / 100 * p;
        return '<section class="hcard glow h-goal"><div class="hhead"><h2>' + h(r("x.your.goals")) + '</h2><button class="hlink" type="button" data-go="/finance">' + h(r("x.view.all")) + '</button></div><div class="goal-ring"><svg viewBox="0 0 140 140" width="100%" height="100%"><circle class="track" cx="70" cy="70" r="58" fill="none" stroke-width="14"/><circle cx="70" cy="70" r="58" fill="none" stroke="#2563eb" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + v.toFixed(1) + " " + p.toFixed(1) + '" transform="rotate(-90 70 70)"/></svg><b>' + s + '%</b></div><div class="goal-name">' + h(o) + '</div><div class="goal-dash" aria-hidden="true" style="width:' + (s > 0 ? Math.max(8, 1.6 * s) : 0) + 'px;max-width:100%"></div><div class="goal-type">' + h(l) + '</div><div class="goal-strip">' + h(t) + "</div></section>";
    }
    function B() {
        var t = 0;
        try {
            for (var e = 0; e < localStorage.length; e++) {
                var a = localStorage.key(e), n = localStorage.getItem(a) || "";
                t += 2 * (a.length + n.length);
            }
        } catch (t) {}
        return t;
    }
    function j() {
        var t = u("#storSize");
        if (t) {
            var e = Math.round(B() / 1024);
            t.textContent = e >= 1024 ? Math.round(e / 102.4) / 10 + " MB" : e + " KB";
        }
    }
    function q(t) {
        var e = {
            netWorth: 0,
            availableMoney: 0,
            cashBalance: 0,
            bankBalance: 0,
            totalActiveLend: 0,
            totalActiveDebt: 0,
            totalInvestmentValue: 0
        };
        if (!t || "object" != typeof t) return e;
        var a = Array.isArray(t.accounts) && t.accounts.length ? t.accounts : [ "Cash" ], n = Array.isArray(t.bankAccounts) ? t.bankAccounts : [], i = {};
        a.forEach(function(t) {
            for (var e = String(t || "Cash").trim(), a = null, s = 0; s < n.length; s++) if (n[s] && String(n[s].name || "").toLowerCase() === e.toLowerCase()) {
                a = n[s];
                break;
            }
            i[e] = a && Number(a.openingBalance) || 0;
        }), (Array.isArray(t.mm_transactions) ? t.mm_transactions : []).forEach(function(t) {
            if (t) {
                var e = Number(t.amount) || 0;
                if ("income" === t.type) {
                    var a = String(t.paymentMethod || "Cash");
                    i[a] = (i[a] || 0) + e;
                } else if ("expense" === t.type) {
                    var n = String(t.paymentMethod || "Cash");
                    i[n] = (i[n] || 0) - e;
                } else if ("transfer" === t.type) {
                    if (t.fromAccount) {
                        var s = String(t.fromAccount);
                        i[s] = (i[s] || 0) - e;
                    }
                    if (t.toAccount) {
                        var o = String(t.toAccount);
                        i[o] = (i[o] || 0) + e;
                    }
                }
            }
        });
        var s = 0, o = 0;
        Object.keys(i).forEach(function(t) {
            var e = Number(i[t]) || 0;
            "cash" === String(t).toLowerCase() ? s += e : o += e;
        }), e.cashBalance = s, e.bankBalance = o, e.availableMoney = s + o;
        var r = 0, l = Array.isArray(t.lendTransactions) ? t.lendTransactions : [], c = Array.isArray(t.lendAdditions) ? t.lendAdditions : [], d = Array.isArray(t.repayments) ? t.repayments : [];
        l.filter(function(t) {
            return t && "pending" === t.status;
        }).forEach(function(t) {
            var e = Number(t.amount) || 0, a = c.filter(function(e) {
                return e && e.loanId === t.id;
            }).reduce(function(t, e) {
                return t + (Number(e.amount) || 0);
            }, 0), n = d.filter(function(e) {
                return e && e.loanId === t.id;
            }).reduce(function(t, e) {
                return t + (Number(e.amount) || 0);
            }, 0);
            r += Math.max(0, e + a - n);
        }), e.totalActiveLend = r;
        var u = 0, p = Array.isArray(t.borrowTransactions) ? t.borrowTransactions : [], h = Array.isArray(t.borrowRepayments) ? t.borrowRepayments : [];
        p.filter(function(t) {
            return t && "active" === t.status;
        }).forEach(function(t) {
            var e = Number(t.amount) || 0, a = h.filter(function(e) {
                return e && e.borrowId === t.id;
            }).reduce(function(t, e) {
                return t + (Number(e.amount) || 0);
            }, 0);
            u += Math.max(0, e - (Number(t.paidAmount) || a));
        }), e.totalActiveDebt = u;
        var v = 0, m = Array.isArray(t.portfolios) ? t.portfolios : [], g = Array.isArray(t.investments) ? t.investments : [], f = Array.isArray(t.withdrawals) ? t.withdrawals : [];
        m.filter(function(t) {
            return t && "active" === t.status;
        }).forEach(function(t) {
            var e = g.filter(function(e) {
                return e && e.portfolioId === t.id;
            }).reduce(function(t, e) {
                return t + (Number(e.amount) || 0);
            }, 0), a = f.filter(function(e) {
                return e && e.portfolioId === t.id;
            }).reduce(function(t, e) {
                return t + (Number(e.amount) || 0);
            }, 0), n = Math.max(0, e - a);
            "number" == typeof t.currentValue && !isNaN(t.currentValue) && t.currentValue >= 0 ? v += t.currentValue : v += n;
        }), e.totalInvestmentValue = v;
        var b = e.availableMoney + e.totalActiveLend + e.totalInvestmentValue - e.totalActiveDebt;
        return e.netWorth = isNaN(b) ? 0 : b, e;
    }
    var R = "ylp_weather_cache", G = {
        ready: !1,
        loading: !1,
        err: "",
        data: null,
        checkedThisSession: !1
    };
    function V() {
        var t = new Date;
        return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
    }
    function z() {
        try {
            var t = function(t) {
                try {
                    return localStorage.getItem(t) || "";
                } catch (t) {
                    return "";
                }
            }(R);
            if (!t) return null;
            var e = JSON.parse(t);
            return e && e.date === V() && e.data && 5 === e.data.v ? e.data : null;
        } catch (t) {
            return null;
        }
    }
    function W(t, e) {
        return new Promise(function(a, n) {
            var i = !1, s = setTimeout(function() {
                i || (i = !0, n(new Error("timeout")));
            }, e || 8e3);
            fetch(t, {
                cache: "no-store"
            }).then(function(t) {
                if (!t.ok) throw new Error("http " + t.status);
                return t.json();
            }).then(function(t) {
                i || (i = !0, clearTimeout(s), a(t));
            }).catch(function(t) {
                i || (i = !0, clearTimeout(s), n(t));
            });
        });
    }
    function J() {
        return new Promise(function(t) {
            if (!navigator.geolocation) return t(null);
            var e = !1, a = setTimeout(function() {
                e || (e = !0, t(null));
            }, 12e3);
            navigator.geolocation.getCurrentPosition(function(n) {
                e || (e = !0, clearTimeout(a), t({
                    lat: n.coords.latitude,
                    lon: n.coords.longitude,
                    acc: Math.round(n.coords.accuracy || 0)
                }));
            }, function() {
                e || (e = !0, clearTimeout(a), t(null));
            }, {
                enableHighAccuracy: !0,
                timeout: 1e4,
                maximumAge: 3e5
            });
        });
    }
    async function U(t) {
        if (!G.loading) {
            if ("off" === t) {
                var e0 = z();
                return e0 && (G.data = e0, G.err = ""), void (G.ready = !0);
            }
            if (!t) {
                var e = z();
                if (e) return G.data = e, G.err = "", void (G.ready = !0);
            }
            G.loading = !0;
            try {
                var a = null, n = "", i = "", s = await J();
                if (!s) return G.err = "nofix", G.data = null, G.ready = !0, void (G.loading = !1);
                a = s, i = "location", n = await async function(t, e) {
                    try {
                        var a = await W("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + t + "&longitude=" + e + "&localityLanguage=en", 8e3);
                        if (!a) return "";
                        var n = String(a.city || a.locality || a.principalSubdivision || "").trim(), i = String(a.principalSubdivision || "").trim();
                        return n ? i && i !== n ? n + ", " + i : n : "";
                    } catch (t) {
                        return "";
                    }
                }(s.lat, s.lon);
                var o = await W("https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto&latitude=" + a.lat + "&longitude=" + a.lon, 8e3), r = null;
                try {
                    r = await W("https://air-quality-api.open-meteo.com/v1/air-quality?current=us_aqi&timezone=auto&latitude=" + a.lat + "&longitude=" + a.lon, 8e3);
                } catch (t) {
                    r = null;
                }
                var l = o && o.current;
                if (!l || "number" != typeof l.temperature_2m) throw new Error("no data");
                var c = o && o.daily || {}, d = {
                    v: 5,
                    t: Math.round(l.temperature_2m),
                    code: l.weather_code,
                    aqi: r && r.current && "number" == typeof r.current.us_aqi ? Math.round(r.current.us_aqi) : null,
                    tmax: c.temperature_2m_max && "number" == typeof c.temperature_2m_max[0] ? c.temperature_2m_max[0] : null,
                    tmin: c.temperature_2m_min && "number" == typeof c.temperature_2m_min[0] ? c.temperature_2m_min[0] : null,
                    pop: c.precipitation_probability_max && "number" == typeof c.precipitation_probability_max[0] ? c.precipitation_probability_max[0] : null,
                    place: n,
                    source: i,
                    lat: Math.round(100 * a.lat) / 100,
                    lon: Math.round(100 * a.lon) / 100,
                    at: (new Date).toISOString()
                };
                G.data = d, G.err = "", function(t, e) {
                    try {
                        localStorage.setItem(t, e);
                    } catch (t) {}
                }(R, JSON.stringify({
                    date: V(),
                    data: d
                }));
            } catch (t) {
                var pv = zA();
                pv ? (G.data = pv, G.err = "stale") : (G.err = "offline", G.data = null);
            }
            G.ready = !0, G.loading = !1;
        }
    }
    function zA() {
        try {
            var t = localStorage.getItem(R);
            if (!t) return null;
            var e = JSON.parse(t);
            return e && e.data && 5 === e.data.v ? e.data : null;
        } catch (t) {
            return null;
        }
    }
    function staleAt(s) {
        if (!s || !s.at) return "";
        try {
            return new Date(s.at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit"
            });
        } catch (t) {
            return "";
        }
    }
    var PRIV = {
        unlocked: !1,
        shown: {},
        reveal: !1
    };
    /* One mask for every card that carries an eye: tapping any eye reveals or hides them all,
       so no card can sit half hidden next to a card that is not. */
    function privTxt(t, e) {
        return PRIV.reveal ? g(t) : "\u2022\u2022\u2022\u2022";
    }
    function eyeBtn(t) {
        var e = PRIV.reveal;
        return '<button class="heye" type="button" data-eye="' + t + '" aria-label="' + h(e ? r("x.hide.amount") : r("x.show.amount")) + '">' + (e ? "\ud83d\ude48" : "\ud83d\udc41") + "</button>";
    }

    /* ---------------- profile picture ----------------
       A photo he picks himself, framed inside the same circle the letter sits in. It is
       cropped on this phone, saved on this phone, and never leaves it: the saved value is
       the finished 256px square, so nothing has to be recalculated later. */
    var PHOTO_KEY = "ylp_profile_photo";
    function photoGet() {
        try {
            var v = localStorage.getItem(PHOTO_KEY);
            return v && v.indexOf("data:image/") === 0 ? v : "";
        } catch (e) { return ""; }
    }
    function photoSet(v) {
        try {
            if (v) localStorage.setItem(PHOTO_KEY, v);
            else localStorage.removeItem(PHOTO_KEY);
        } catch (e) {}
    }
    function avatarInner(letter) {
        var p = photoGet();
        return p ? '<img class="h-avatar-img" src="' + p + '" alt="">' : h(letter);
    }
    function photoDraw(cv, img, zoom, offX) {
        var w = cv.width, hh = cv.height, ctx = cv.getContext("2d");
        ctx.clearRect(0, 0, w, hh);
        ctx.save();
        ctx.beginPath();
        ctx.arc(w / 2, hh / 2, w / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        var scale = Math.max(w / img.width, hh / img.height) * zoom;
        var dw = img.width * scale, dh = img.height * scale;
        var dx = (w - dw) / 2 + offX * w, dy = (hh - dh) / 2;
        ctx.drawImage(img, dx, dy, dw, dh);
        ctx.restore();
    }
    function photoAdjust(file, onDone) {
        var fr = new FileReader();
        fr.onload = function() {
            var img = new Image();
            img.onload = function() {
                var host = document.createElement("div");
                host.className = "pf-modal";
                host.innerHTML = '<div class="pf-card" role="dialog" aria-modal="true"><h3>' + h(r("photo.adjust")) +
                    '</h3><div class="pf-stage"><canvas id="pfCanvas" width="240" height="240"></canvas></div>' +
                    '<label class="pf-lbl" for="pfZoom">' + h(r("photo.zoom")) + '</label>' +
                    '<input class="pf-zoom" id="pfZoom" type="range" min="1" max="3" step="0.01" value="1">' +
                    '<div class="hint">' + h(r("photo.hint")) + '</div>' +
                    '<div class="pf-actions"><button class="btn ghost" type="button" id="pfCancel">' + h(r("x.cancel")) +
                    '</button><button class="btn" type="button" id="pfSave">' + h(r("x.save")) + '</button></div></div>';
                document.body.appendChild(host);
                var cv = host.querySelector("#pfCanvas"), zoom = 1, offX = 0;
                photoDraw(cv, img, zoom, offX);
                host.querySelector("#pfZoom").oninput = function() {
                    zoom = Number(this.value) || 1;
                    photoDraw(cv, img, zoom, offX);
                };
                var drag = null;
                cv.addEventListener("pointerdown", function(e) {
                    drag = { x: e.clientX, off: offX };
                    cv.setPointerCapture(e.pointerId);
                });
                cv.addEventListener("pointermove", function(e) {
                    if (!drag) return;
                    offX = Math.max(-0.5, Math.min(0.5, drag.off + (e.clientX - drag.x) / cv.clientWidth));
                    photoDraw(cv, img, zoom, offX);
                });
                cv.addEventListener("pointerup", function() { drag = null; });
                cv.addEventListener("pointercancel", function() { drag = null; });
                host.querySelector("#pfCancel").onclick = function() { host.remove(); };
                host.querySelector("#pfSave").onclick = function() {
                    var out = document.createElement("canvas");
                    out.width = 256; out.height = 256;
                    photoDraw(out, img, zoom, offX);
                    var url = "";
                    try { url = out.toDataURL("image/jpeg", 0.9); } catch (e) { url = ""; }
                    host.remove();
                    if (url) onDone(url);
                };
            };
            img.onerror = function() {};
            img.src = String(fr.result || "");
        };
        fr.readAsDataURL(file);
    }
    function photoWire() {
        var prev = u("#pfPrev"), pick = u("#pfPick"), clr = u("#pfClear"), file = u("#pfFile");
        if (!prev || !pick || !file) return;
        var show = function() {
            var p = photoGet();
            prev.innerHTML = p ? '<img src="' + p + '" alt="">' : '<span id="pfLetter">' + h(String((d.settings && d.settings.name || "").trim().charAt(0) || "Y").toUpperCase()) + "</span>";
            if (clr) clr.style.display = p ? "" : "none";
        };
        show();
        pick.onclick = function() { file.click(); };
        file.onchange = function() {
            var f = file.files && file.files[0];
            file.value = "";
            if (!f) return;
            photoAdjust(f, function(url) {
                photoSet(url);
                show();
                m(r("photo.saved"));
            });
        };
        if (clr) clr.onclick = function() {
            photoSet("");
            show();
            m(r("photo.removed"));
        };
    }

    function bioCapable() {
        try {
            return !!(window.YugNative && typeof window.YugNative.call === "function");
        } catch (t) {
            return !1;
        }
    }
    /* Is a fingerprint actually set up on this phone? The switch stays on the screen
       either way, so he can see it exists and is told what to do first. */
    function bioReady() {
        try {
            if (!bioCapable()) return !1;
            var s = window.YugNative.call("bioEnrolled", "");
            if (!s) return !1;
            var o = JSON.parse(s);
            return !!o.enrolled;
        } catch (e) {
            return !1;
        }
    }
    function askPinForSensitive(then) {
        var was = PRIV.unlocked;
        askPin(function() {
            PRIV.unlocked = was; // opening the Vault must not reveal the dashboard amounts
            then && then();
        });
    }
    /* The raw bridge answers with a JSON string; everything that reads its fields needs it parsed. */
    function bridgeJson(method, arg) {
        try {
            var raw = window.YugNative.call(method, arg == null ? "" : String(arg));
            if (raw == null || raw === "") return null;
            return (typeof raw === "string") ? JSON.parse(raw) : raw;
        } catch (e) {
            return null;
        }
    }
    function bioAsk() {
        // The phone answers later than the tap. The shell shows its own prompt, then either
        // calls YugBioResult or leaves the answer in its own record, so both are watched:
        // a lost callback must never turn a successful fingerprint into a password prompt.
        return new Promise(function(resolve) {
            var done = !1;
            var timer = null;
            function finish(ok) {
                if (done) return;
                done = !0;
                if (timer) clearInterval(timer);
                resolve(!!ok);
            }
            try {
                if (!window.YugNative || "function" != typeof window.YugNative.call) return finish(!1);
                window.YugBioResult = function(ok) {
                    finish(ok);
                };
                var r = bridgeJson("bioUnlock", "");
                if (!r || !0 !== r.asked) return finish(!(!r || !r.ok));
                // while the phone's prompt is open, ask the shell what it decided
                var waited = 0;
                timer = setInterval(function() {
                    waited += 500;
                    var last = null;
                    try {
                        last = bridgeJson("bioResult", "");
                    } catch (e) {
                        last = null;
                    }
                    if (last && !0 === last.ok) return finish(!0);
                    if (last && !1 === last.ok) return finish(!1);
                    if (waited >= 6e4) finish(!1); // a minute of silence: the password card takes over
                }, 500);
            } catch (t) {
                finish(!1);
            }
        });
    }
    /* The phone's fingerprint can only answer yes or no, so the data key has to
       come from the phone itself: the shell seals it behind the fingerprint and
       releases it only on a good touch. If any part of that fails, nothing here
       runs and the password card opens the app exactly as it always has. */
    function bioUnsealKey() {
        return new Promise(function(resolve) {
            var done = !1, timer = null;
            function finish(ok) {
                if (done) return;
                done = !0;
                if (timer) clearInterval(timer);
                if (!ok) return resolve(null);
                var sec = bridgeJson("bioSecret", "");
                resolve(sec && !0 === sec.ok && sec.dek ? String(sec.dek) : null);
            }
            try {
                var r = bridgeJson("bioUnseal", "");
                if (!r || !0 !== r.asked) return finish(!1);
                var waited = 0;
                timer = setInterval(function() {
                    waited += 500;
                    var last = bridgeJson("bioResult", "");
                    if (last && !0 === last.ok) return finish(!0);
                    if (last && !1 === last.ok) return finish(!1);
                    if (waited >= 6e4) finish(!1);
                }, 500);
            } catch (e) { finish(!1); }
        });
    }
    async function sealBioKey() {
        try {
            if (!(d.settings && d.settings.bioLock) || !bioCapable() || !t.lock.sealForBio) return;
            var hex = await t.lock.sealForBio();
            if (hex && window.YugNative && window.YugNative.call) window.YugNative.call("bioSeal", hex);
        } catch (e) {}
    }
    function openBioUnlock() {
        try {
            if (!bioCapable() || !t.lock || !t.lock.unlockWithDek) return;
            var go = function(st) {
                if (st && !1 === st.bioLock) return;
                bioUnsealKey().then(function(hex) {
                    if (!hex) return null;
                    return t.lock.unlockWithDek(hex).then(function() { return T(); });
                }).catch(function() {});
            };
            if (d.settings) return go(d.settings);
            t.settings.load().then(function(st) { d.settings = st || d.settings; go(d.settings); }).catch(function() {});
        } catch (e) {}
    }
    function unlockReveal(then) {
        var s = d.settings || {};
        if (!s.bioLock || !bioCapable()) return void askPin(then);
        bioAsk().then(function(ok) {
            if (ok) {
                PRIV.unlocked = !0;
                then && then();
                return;
            }
            askPin(then);
        });
    }
    var BIOBUSY = !1;
    function unlockForSensitive(then) {
        var s = d.settings || {};
        if (!s.bioLock || !bioCapable()) return void askPinForSensitive(then);
        if (BIOBUSY) return;
        BIOBUSY = !0;
        bioAsk().then(function(ok) {
            BIOBUSY = !1;
            if (ok) return void (then && then());
            askPinForSensitive(then);
        }, function() {
            BIOBUSY = !1;
            askPinForSensitive(then);
        });
    }
    async function vaultHandKey() {
        try {
            var k = await window.YugCore.lock.vaultKeyHex();
            var f = u("#vaultFrame");
            if (f && f.contentWindow) f.contentWindow.postMessage({ yg: "vault-key", key: k }, "*");
        } catch (t) {}
    }
    function vaultLockFrames() {
        try {
            var f = u("#vaultFrame");
            if (f && f.contentWindow) f.contentWindow.postMessage({ yg: "vault-lock" }, "*");
        } catch (t) {}
    }
    var PINQ = [];
    function askPin(t) {
        var open = document.querySelector(".pinov");
        if (open) {
            if (t) PINQ.push(t);
            var oi = open.querySelector("#pinOvInput");
            if (oi) oi.focus();
            return;
        }
        PINQ = t ? [t] : [];
        var e = document.createElement("div");
        e.className = "pinov", e.innerHTML = '<div class="pincard"><b>' + h(r("lock.enterPassword")) + '</b><input class="input pin" id="pinOvInput" type="password" inputmode="numeric" maxlength="16" autocomplete="off" placeholder="\u2022\u2022\u2022\u2022"><div class="err" id="pinOvErr"></div><div class="actions"><button class="btn" id="pinOvGo">' + h(r("common.open")) + '</button><button class="btn ghost" id="pinOvNo">' + h(r("common.cancel")) + "</button></div></div>", document.body.appendChild(e);
        var a = e.querySelector("#pinOvInput"), n = e.querySelector("#pinOvErr"), i = e.querySelector("#pinOvGo");
        function s() {
            e.remove();
        }
        e.querySelector("#pinOvNo").onclick = function() { PINQ = []; s(); }, i.onclick = async function() {
            i.disabled = !0;
            try {
                await window.YugCore.lock.unlock(a.value), PRIV.unlocked = !0, s(); var pq = PINQ; PINQ = []; for (var qi = 0; qi < pq.length; qi++) { try { pq[qi](); } catch (qe) {} }
            } catch (o) {
                n.textContent = o && o.message ? o.message : r("lock.wrong"), i.disabled = !1, a.value = "", a.focus();
            }
        }, a.onkeydown = function(t) {
            "Enter" === t.key && i.click();
        }, setTimeout(function() {
            a.focus();
        }, 60);
    }
    function wLabel() {
        var t = "";
        try {
            t = String(r("x.check.again") || "");
        } catch (e) {}
        return t && t.indexOf("x.check.again") < 0 ? t : "Refresh";
    }
    function X() {
        var t, e, a, n, i, s = G.data;
        if (s) {
            var o = s.place ? s.place : r("x.your.location");
            s.place || null == s.lat || (o += " (" + s.lat + ", " + s.lon + ")"), t = '<b class="hamt tnum">' + h(s.t + "°C") + '</b><div class="hfoot"><span class="hsub">' + h((a = s.code, i = (n = {
                0: [ "Clear sky", "साफ़ आसमान" ],
                1: [ "Mostly clear", "ज़्यादातर साफ़" ],
                2: [ "Partly cloudy", "कुछ बादल" ],
                3: [ "Cloudy", "बादल" ],
                45: [ "Fog", "कोहरा" ],
                48: [ "Fog", "कोहरा" ],
                51: [ "Light drizzle", "हल्की फुहार" ],
                53: [ "Drizzle", "फुहार" ],
                55: [ "Heavy drizzle", "तेज़ फुहार" ],
                61: [ "Light rain", "हल्की बारिश" ],
                63: [ "Rain", "बारिश" ],
                65: [ "Heavy rain", "तेज़ बारिश" ],
                71: [ "Light snow", "हल्की बर्फ़" ],
                73: [ "Snow", "बर्फ़" ],
                75: [ "Heavy snow", "तेज़ बर्फ़" ],
                80: [ "Rain showers", "बारिश की बौछार" ],
                81: [ "Rain showers", "बारिश की बौछार" ],
                82: [ "Heavy showers", "तेज़ बौछार" ],
                95: [ "Thunderstorm", "आंधी-तूफ़ान" ],
                96: [ "Thunderstorm", "आंधी-तूफ़ान" ],
                99: [ "Thunderstorm", "आंधी-तूफ़ान" ]
            })[a] || [ "Weather", "मौसम" ], E("extra.weather." + (n[a] ? a : "default"), N(i[0], i[1])))) + " · " + h(o) + (null != s.aqi ? " · " + h(r("weather.aqi")) + " " + s.aqi + " " + h(null == (e = s.aqi) ? "" : r(e <= 50 ? "x.good" : e <= 100 ? "x.moderate" : e <= 150 ? "x.poor.for.sensitive.people" : e <= 200 ? "x.unhealthy" : e <= 300 ? "x.very.unhealthy" : "x.hazardous")) : "") + '</span><span class="wrest">' + h(r("x.from.your.location")) + "</span></div>" + (null != s.tmax && null != s.tmin ? '<div class="wrest">' + h(r("weather.today")) + " " + Math.round(s.tmax) + "° / " + Math.round(s.tmin) + "°" + (null != s.pop ? " · " + h(r("weather.rain")) + " " + Math.round(s.pop) + "%" : "") + "</div>" : "") + ("stale" === G.err ? '<div class="wrest">' + h(r("weather.offline")) + " · " + h(staleAt(s)) + '</div><button class="hlink" type="button" id="wRetry">' + h(r("x.try.again")) + "</button>" : "");
        } else t = "nofix" === G.err ? '<b class="hamt tnum">--</b><div class="hfoot"><span class="hsub">' + h(r("x.weather.needs.your.location")) + '</span><button class="hlink" type="button" id="wRetry">' + h(r("x.try.again")) + "</button></div>" : "offline" === G.err ? '<b class="hamt tnum">--</b><div class="hfoot"><span class="hsub">' + h(r("weather.offline")) + '</span><button class="hlink" type="button" id="wRetry">' + h(r("x.try.again")) + "</button></div>" : '<b class="hamt tnum">--</b><div class="hfoot"><span class="hsub">' + h(r("weather.offline")) + "</span></div>";
        return '<section class="hcard glow t-t h-center"><div class="hrow"><span class="hchip" aria-hidden="true">⛅</span><span class="hlabel">' + h(r("weather.title")) + '</span><button class="wrefresh' + (G.loading ? " isload" : "") + '" id="wRefresh" type="button"' + (G.loading ? " disabled" : "") + ' aria-label="' + h(wLabel()) + '" title="' + h(wLabel()) + '">⟳</button></div>' + t + "</section>";
    }
    async function Q() {
        if (!G.checkedThisSession) {
            G.checkedThisSession = !0;
            var t = G.data;
            if (t && null != t.lat && "location" === t.source) {
                var e, a, n, i, s, o, r, l = await J();
                if (l) if (e = t.lat, a = t.lon, n = l.lat, i = l.lon, s = (n - e) * Math.PI / 180, o = (i - a) * Math.PI / 180, r = Math.sin(s / 2) * Math.sin(s / 2) + Math.cos(e * Math.PI / 180) * Math.cos(n * Math.PI / 180) * Math.sin(o / 2) * Math.sin(o / 2), !(12742 * Math.asin(Math.min(1, Math.sqrt(r))) < 25)) G.ready = !1, await U(!0), "/home" === k() && ge();
            }
        }
    }

    /* Nothing that has passed stays behind. A reminder is gone once its time has gone; a task
       is gone once its day is over, or its time if it had one. No history is kept, by his ask. */
    function pruneCalendar() {
        try {
            var raw = localStorage.getItem("yuglife_calendar");
            if (!raw) return 0;
            var list = JSON.parse(raw);
            if (!Array.isArray(list)) return 0;
            var now = Date.now(), gone = 0;
            var keep = list.filter(function(e) {
                if (!e || !e.date) return false;
                var day = String(e.date).slice(0, 10);
                var hm = String(e.time || "");
                var at = new Date(day + "T" + (/^\d{1,2}:\d{2}/.test(hm) ? hm : "23:59") + ":00").getTime();
                if (!isFinite(at)) return true;
                if (at < now) { gone++; return false; }
                return true;
            });
            if (gone) localStorage.setItem("yuglife_calendar", JSON.stringify(keep));
            return gone;
        } catch (e) { return 0; }
    }
    async function pruneTasks(list) {
        var now = new Date(), today = I(now), hhmm = now.toTimeString().slice(0, 5);
        for (var i = 0; i < (list || []).length; i++) {
            var t = list[i];
            if (!t || !t.due) continue;
            var due = et(t.due);
            var passed = t.time ? (due < today || (due === today && String(t.time) < hhmm)) : due < today;
            if (!passed) continue;
            try { await window.YugCore.store.remove("utilities", t.id); } catch (e) {}
        }
    }

    var K = !1;
    var Z = {
        health: null,
        work: null,
        events: [],
        reminders: [],
        tasks: [],
        tasksOpen: 0,
        tasksAll: 0
    };
    function $(t) {
        try {
            var e = localStorage.getItem(t);
            return e ? JSON.parse(e) : null;
        } catch (t) {
            return null;
        }
    }
    function tt() {
        var t = new Date;
        return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
    }
    function et(t) {
        var e = String(null == t ? "" : t).trim(), a = e.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (a) return a[1] + "-" + a[2] + "-" + a[3];
        if (a = e.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/)) return a[3] + "-" + ("0" + a[2]).slice(-2) + "-" + ("0" + a[1]).slice(-2);
        var n = new Date(e);
        return isNaN(n.getTime()) ? "" : n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0");
    }
    function at() {
        var t = null;
        try {
            t = JSON.parse(localStorage.getItem("wtp_single_user_data") || "null");
        } catch (e) {
            t = null;
        }
        if (!t || "object" != typeof t) return null;
        var e = t.data && "object" == typeof t.data ? t.data : t, a = e.attendance || {}, n = e.profile || {}, i = new Date, s = i.getFullYear(), o = i.getMonth(), r = s + "-" + String(o + 1).padStart(2, "0"), l = new Date(s, o + 1, 0).getDate(), c = {
            P: 1,
            HD: 1,
            CL: 1,
            EL: 1,
            SL: 1
        };
        function d(t) {
            for (var e = new Date(t), n = 0; n < 15; n++) {
                e.setDate(e.getDate() - 1);
                var i = e.getFullYear() + "-" + String(e.getMonth() + 1).padStart(2, "0") + "-" + String(e.getDate()).padStart(2, "0"), s = a[i];
                if (s) return !!c[s.status];
            }
            return !1;
        }
        for (var u = 0, p = 0, h = 1; h <= l; h++) {
            var v = r + "-" + String(h).padStart(2, "0"), m = a[v];
            m && (p += Number(m.ot) || 0, "P" === m.status || "HD" === m.status ? u += "HD" === m.status ? .5 : 1 : c[m.status] ? u += 1 : "H" !== m.status && "WO" !== m.status || !d(v) || (u += 1));
        }
        var g = parseFloat(n.gross) || 0, f = parseFloat(n.basic) || 0, b = "BASIC" === n.otBasis ? f : g, y = g / l, k = Math.floor(parseFloat(n.duty) || 0), w = k > 0 ? b / l / k : 0, x = Math.round(u * y), S = Math.round(p * w);
        return {
            duty: u,
            ot: Math.round(10 * p) / 10,
            amount: x + S,
            any: !!(g || u || p)
        };
    }
    function nt(t) {
        var e = Math.max(0, Math.round(Number(t) || 0));
        return e >= 1e7 ? "₹" + (e / 1e7).toFixed(e % 1e7 == 0 ? 0 : 1) + "Cr" : e >= 1e5 ? "₹" + (e / 1e5).toFixed(e % 1e5 == 0 ? 0 : 1) + "L" : e >= 1e3 ? "₹" + (e / 1e3).toFixed(e % 1e3 == 0 ? 0 : 1) + "k" : "₹" + e;
    }
    function it() {
        var t = oe(), e = {
            lend: {
                total: 0,
                open: 0,
                top: 0
            },
            borrow: {
                total: 0,
                open: 0,
                top: 0
            }
        };
        if (!t) return e;
        var a = Array.isArray(t.lendAdditions) ? t.lendAdditions : [], n = Array.isArray(t.repayments) ? t.repayments : [], i = Array.isArray(t.borrowRepayments) ? t.borrowRepayments : [];
        return (Array.isArray(t.lendTransactions) ? t.lendTransactions : []).forEach(function(t) {
            if (t && "pending" === t.status) {
                var i = a.filter(function(e) {
                    return e && e.loanId === t.id;
                }).reduce(function(t, e) {
                    return t + (Number(e.amount) || 0);
                }, 0), s = n.filter(function(e) {
                    return e && e.loanId === t.id;
                }).reduce(function(t, e) {
                    return t + (Number(e.amount) || 0);
                }, 0), o = Math.max(0, (Number(t.amount) || 0) + i - s);
                o <= 0 || (e.lend.total += o, e.lend.open += 1, o > e.lend.top && (e.lend.top = o));
            }
        }), (Array.isArray(t.borrowTransactions) ? t.borrowTransactions : []).forEach(function(t) {
            if (t && "active" === t.status) {
                var a = i.filter(function(e) {
                    return e && e.borrowId === t.id;
                }).reduce(function(t, e) {
                    return t + (Number(e.amount) || 0);
                }, 0), n = Math.max(0, (Number(t.amount) || 0) - (Number(t.paidAmount) || a));
                n <= 0 || (e.borrow.total += n, e.borrow.open += 1, n > e.borrow.top && (e.borrow.top = n));
            }
        }), e;
    }
    function st(t, e) {
        var a = "lend" === t, n = r(a ? "x.lent2" : "x.borrowed"), i = a ? "↗️" : "↙️", s = e.open ? (1 === e.open ? r("x.1.open") : r("x.dyn.n.open", {
            n: e.open
        })) + " · " + r("x.largest") + privTxt(e.top, "sub") : r("x.nothing.open");
        return '<div class="hb-row"><span class="hchip" aria-hidden="true">' + i + '</span><span class="hb-txt"><b>' + h(n) + "</b><span>" + h(s) + '</span></span><b class="hb-amt tnum">' + h(privTxt(e.total, "sub")) + "</b></div>";
    }
    function ot(t) {
        var e = new Date(t), a = new Date, n = new Date(a.getFullYear(), a.getMonth(), a.getDate()), i = new Date(e.getFullYear(), e.getMonth(), e.getDate()), s = Math.round((i - n) / 864e5);
        if (0 === s) return r("x.today");
        if (1 === s) return r("x.tomorrow");
        return e.getDate() + " " + [ "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" ][e.getMonth()];
    }
    function rt() {
        for (var t = d.settings || {}, e = String(t.name || "").trim(), a = e ? e.charAt(0).toUpperCase() : "Y", n = (new Date).getHours(), i = r(n < 5 ? "x.good.night" : n < 12 ? "x.good.morning" : n < 17 ? "x.good.afternoon" : n < 21 ? "x.good.evening" : "x.good.night"), s = n < 5 || n >= 21 ? "🌙" : n < 12 ? "☀️" : n < 17 ? "🌤️" : "🌇", o = function() {
            for (var t = [], e = new Date, a = 5; a >= 0; a--) {
                var n = new Date(e.getFullYear(), e.getMonth() - a, 1), i = n.getFullYear() + "-" + v(n.getMonth() + 1), s = ie.months && ie.months[i] || {
                    income: 0,
                    expense: 0
                };
                t.push({
                    income: s.income || 0,
                    expense: s.expense || 0
                });
            }
            return t;
        }(), l = o[o.length - 1] || {
            income: 0,
            expense: 0
        }, c = o[o.length - 2] || {
            income: 0,
            expense: 0
        }, u = [], p = [], m = 0; m < o.length; m++) u.push(o[m].income), p.push(o[m].expense);
        var f, b, y, k, w = l.income > 0 || l.expense > 0;
        if (!w) try {
            var x = it();
            (x.lend.total > 0 || x.borrow.total > 0) && (w = !0);
        } catch (t) {}
        return '<div class="home"><section class="h-profile glow"><span class="h-avatar" aria-hidden="true">' + avatarInner(a) + '</span><div class="h-who"><b>' + h(e || r("x.welcome")) + "</b><span>" + h(i) + " " + s + "</span><span>" + h(r(n < 5 || n >= 21 ? "x.have.a.peaceful.night" : n < 17 ? "x.have.a.great.day" : "x.have.a.good.evening")) + '</span></div><span class="h-sep" aria-hidden="true"></span><div class="h-cal"><span class="cal-ic" aria-hidden="true"><i></i><b id="calDay">' + (new Date).getDate() + '</b></span><div><b id="date">&nbsp;</b><span class="ctime tnum" id="clock">--:--</span></div></div></section><section class="h-quote">“' + h("YugLife - Your Data Your Control") + "”</section>" + (zt("networth") ? (y = q(oe()), (k = []).push(r("x.cash") + privTxt(y.cashBalance, "sub")), k.push(r("x.bank") + privTxt(y.bankBalance, "sub")), y.totalActiveLend && k.push(r("x.lent") + privTxt(y.totalActiveLend, "sub")), y.totalInvestmentValue && k.push(r("x.investments") + privTxt(y.totalInvestmentValue, "sub")), y.totalActiveDebt && k.push(r("x.owed") + "-" + privTxt(y.totalActiveDebt, "sub")), '<section class="hcard glow t-g h-networth h-center"><div class="hrow"><span class="hchip" aria-hidden="true">🏦</span><span class="hlabel">' + h(r("x.total.net.worth")) + '</span>' + eyeBtn("nw") + '</div><b class="hamt tnum">' + h(privTxt(y.netWorth, "nw")) + '</b><div class="hfoot"><span class="hsub">' + h(k.join(" · ")) + "</span></div></section>") : "") + (zt("money") ? '<div class="h-2">' + O("in", r("x.this.month.income"), l.income, u, l.income, c.income) + O("out", r("x.this.month.expense"), l.expense, p, l.expense, c.expense) + "</div>" : "") + (w || !zt("money") ? "" : '<div class="h-empty">' + h(r("x.nothing.in.finance.yet")) + "</div>") + (zt("lend") ? (b = it(), '<section class="hcard glow t-l"><div class="hhead"><h2>' + h(r("x.lent.borrowed")) + '</h2><button class="hlink" type="button" data-go="/finance">' + h(r("x.finance")) + "</button></div>" + st("lend", b.lend) + '<div class="hb-line" aria-hidden="true"></div>' + st("borrow", b.borrow) + "</section>") : "") + (zt("reminder") || zt("invest") ? '<div class="h-2">' + (zt("reminder") ? function() {
            var t = Z.reminders || [];
            if (!t.length) return '<section class="hcard glow t-t h-mini h-center"><div class="hrow"><span class="hchip" aria-hidden="true">⏰</span><span class="hlabel">' + h(r("x.upcoming.reminder")) + '</span></div><b class="hbig tnum" style="font-size:14px">' + h(r("x.nothing.ahead")) + '</b><span class="hsub">' + h(r("x.add.one.in.health")) + "</span></section>";
            var e = t[0], a = t.slice(1).map(function(t) {
                return '<span class="hrem-row"><b class="tnum">' + h(t.time) + "</b> " + h(ot(t.at)) + " · " + h(String(t.title || "").slice(0, 24)) + "</span>";
            }).join("");
            return '<section class="hcard glow t-t h-mini"><div class="hrow"><span class="hchip" aria-hidden="true">⏰</span><span class="hlabel">' + h(r("x.upcoming.reminder")) + '</span><span class="grow"></span><button class="hlink" type="button" data-go="/health/reminders">' + h(r("x.all")) + '</button></div><b class="hmid tnum hrem-time">' + h(e.time) + '</b><span class="hsub">' + h(ot(e.at)) + '</span><span class="hrem-t">' + h(String(e.title || "")) + "</span>" + (a ? '<div class="hrem-rest">' + a + "</div>" : "") + "</section>";
        }() : "") + (zt("invest") ? function() {
            var t = {
                totalInvestmentValue: 0
            }, e = 0;
            try {
                var a = oe();
                t = q(a), e = (Array.isArray(a.portfolios) ? a.portfolios.filter(function(t) {
                    return t && "active" === t.status;
                }) : []).length;
            } catch (t) {}
            var n = Math.max(0, Number(t.totalInvestmentValue) || 0), i = '<img class="hchip-img" src="assets/yugfinance-logo-128.jpg" alt="" width="30" height="30" loading="lazy" decoding="async">';
            return n ? F("g", i, r("x.investments2"), privTxt(n, "inv"), e ? 1 === e ? r("x.dyn.1.portfolio") : r("x.dyn.n.portfolio", {
                n: e
            }) : r("x.from.finance"), !0, "inv") : F("g", i, r("x.investments2"), r("x.not.added"), r("x.add.a.portfolio.in"), !0, "inv");
        }() : "") + "</div>" : "") + (zt("tasks") ? function() {
            var t, e = Z.tasks || [];
            if (e.length) {
                for (var a = "", n = 0; n < e.length && n < 3; n++) {
                    var i = e[n] || {};
                    a += '<div class="hsub">' + h((i.time ? String(i.time) + " " : "") + String(i.title || "")) + "</div>";
                }
                t = '<div class="hlist">' + a + '</div><div class="hsub">' + (Z.tasksOpen || e.length) + " " + h(r("x.to.do")) + "</div>";
            } else t = '<div class="h-empty">' + h(Z.tasksAll ? r("x.nothing.for.today") : r("x.no.tasks.yet")) + "</div>";
            return '<section class="hcard glow"><div class="hhead"><h2>' + h(r("x.todays.tasks")) + '</h2><button class="hlink" type="button" data-go="/tasks">' + h(r("x.view.all")) + "</button></div>" + t + "</section>";
        }() : "") + (zt("work") || zt("special") ? '<div class="h-2">' + (zt("work") ? function() {
            var t = at(), e = '<img class="hchip-img" src="assets/yugtime-logo-128.jpg" alt="" width="30" height="30" loading="lazy" decoding="async">';
            if (!t || !t.any) return F("o", e, r("x.worktime"), r("x.not.marked"), r("x.mark.duty.in.worktime"), !0);
            var a = r("x.dyn.duty.ot", {
                duty: t.duty,
                ot: t.ot
            });
            return F("o", e, r("x.worktime"), nt(t.amount), a, !0);
        }() : "") + (zt("special") ? function() {
            var t = new Date, e = _(I(t)), a = "", n = "", i = "";
            if (e.length) n = N(e[0].en, e[0].hi), i = r("dash.today"), e.length > 1 && (i += " · " + N(e[1].en, e[1].hi)); else for (var s = 1; s <= 400; s++) {
                var o = new Date(t.getFullYear(), t.getMonth(), t.getDate() + s), l = _(I(o));
                if (l.length) {
                    n = N(l[0].en, l[0].hi), i = Y(o) + " · " + (1 === s ? r("dash.tomorrow") : r("dash.daysAway", {
                        n: s
                    }));
                    break;
                }
            }
            n && (a += '<span class="hspec-name">' + h(n) + (e.length ? "" : '<span class="htag">' + h(r("x.upcoming")) + "</span>") + '</span><span class="hspec-sub">' + h(i) + "</span>");
            var c = Z.events[0];
            return c && (a += '<div class="hsep2"></div><span class="hspec-sub"><span class="htag">' + h(r("x.upcoming")) + "</span> " + h(r("dash.nextEvent")) + ": " + h(String(c.text || "").slice(0, 24)) + " · " + h(et(c.date)) + "</span>"), a || (a = '<div class="h-empty">' + h(r("dash.noSpecial")) + "</div>"), '<section class="hcard glow t-l h-mini"><div class="hhead"><h2>' + h(r("dash.todaySpecial")) + '</h2><button class="hlink" type="button" data-go="/utilities/calendar">' + h(r("dash.calendar")) + "</button></div>" + a + "</section>";
        }() : "") + "</div>" : "") + (zt("weather") ? X() : "") + (zt("quick") ? function() {
            for (var t = [ [ "t-g", "IMGW:assets/yugfinance-logo-128.jpg", r("x.yug.finance.manager"), "/finance" ], [ "t-b", "IMGW:assets/yugtime-logo-128.jpg", r("x.worktime.pro"), "/worktime" ], [ "t-v", "IMG:assets/vault-logo-128.jpg", r("x.vault"), "/tool/vault" ], [ "t-o", "IMG:assets/health-logo-128.jpg", r("x.health.and.fitness"), "/health" ], [ "t-t", "IMG:assets/yugmind-mark-128.jpg", r("x.yugmind.ai"), "/tool/yugmind" ], [ "t-l", "🗓️", r("util.calendar"), "/utilities/calendar" ], [ "t-g", "📝", r("x.notes"), "/tool/notes" ], [ "t-b", "🧮", r("x.calculator"), "/calculator" ] ], e = '<section class="hcard glow"><div class="hhead"><h2>' + h(r("x.quick.access")) + '</h2></div><div class="h-tiles">', a = 0; a < t.length; a++) {
                var n = String(t[a][1]), i = 0 === n.indexOf("IMGW:"), s = i || 0 === n.indexOf("IMG:"), o = i ? n.slice(5) : n.slice(4), l = s ? '<span class="hchip t-img' + (i ? " w" : "") + '"><img src="' + h(o) + '" alt="" width="30" height="30" loading="lazy" decoding="async"></span>' : '<span class="hchip" aria-hidden="true">' + n + "</span>";
                e += '<button class="htile ' + t[a][0] + '" type="button" data-go="' + t[a][3] + '">' + l + "<span>" + h(t[a][2]) + "</span></button>";
            }
            return e + "</div></section>";
        }() : "") + (zt("goals") ? H() : "") + (zt("storage") ? (f = Math.round(B() / 1024), '<section class="hcard glow h-store"><div class="hhead"><h2>' + h(r("x.storage")) + '</h2></div><p class="hsub">' + h(r("x.your.data.stays.on")) + '</p><p class="hsub">' + h(r("x.local.storage")) + '<b id="storSize">' + f + " KB</b> " + h(r("x.on.this.device.only")) + "</p></section>") : "") + "</div>";
    }
    function lt(t, e) {
        return '<div class="empty"><b>' + h(t) + "</b>" + h(e) + "</div>";
    }
    var ct = {
        finance: '<path d="M4 19V9M10 19V5M16 19v-7M21 19H3"/>',
        health: '<path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9z"/>',
        vault: '<rect x="4" y="10" width="16" height="10" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
        utilities: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
        notes: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4"/><path d="M9 12h6M9 16h4"/>',
        calculator: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7"/><path d="M8.5 12h1M12 12h1M15.5 12h1M8.5 16h1M12 16h1M15.5 16h1"/>',
        resume: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4"/><path d="M9 12h6M9 16h3"/>',
        worktime: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
        yugpdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4"/><path d="M9 12h1.6a1.6 1.6 0 0 1 0 3.2H9V12zm4.2 0v3.2m2.4-3.2h1.8m-1.8 1.6h1.6"/>',
        yugmind: '<rect x="5" y="7" width="14" height="11" rx="3.5"/><circle cx="9.6" cy="12" r="1.1"/><circle cx="14.4" cy="12" r="1.1"/><path d="M12 3.5V7"/>',
        hub: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>'
    }, dt = {
        finance: "g",
        health: "r",
        vault: "b",
        utilities: "t",
        notes: "p",
        calculator: "o",
        resume: "v",
        worktime: "o",
        yugpdf: "r",
        yugmind: "l",
        hub: "b"
    }, ut = {
        yugmind: "assets/yugmind-mark-128.jpg",
        worktime: "assets/yugtime-logo-128.jpg",
        finance: "assets/yugfinance-logo-128.jpg",
        vault: "assets/vault-logo-128.jpg",
        health: "assets/health-logo-128.jpg"
    }, pt = {
        worktime: 1,
        finance: 1
    }, ht = "task:", vt = 0;
    function mt(t) {
        return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
    }
    async function gt() {
        var e = [];
        try {
            e = await t.store.all("utilities");
        } catch (t) {
            e = [];
        }
        for (var a = [], n = 0; n < e.length; n++) {
            var i = e[n];
            i && !i.corrupt && i.data && 0 === String(i.id).indexOf(ht) && a.push(Object.assign({
                id: i.id
            }, i.data));
        }
        return a;
    }
    function ft(t) {
        return t && t.due ? et(t.due) : "";
    }
    function bt(t, e) {
        return (ft(t) || "9999-99-99").localeCompare(ft(e) || "9999-99-99") || String(t.time || "99:99").localeCompare(String(e.time || "99:99")) || String(t.title || "").localeCompare(String(e.title || ""));
    }
    function yt(t) {
        if (!t) return r("x.no.date");
        var e = tt();
        if (t === e) return r("x.today");
        var a = new Date;
        return a.setDate(a.getDate() + 1), t === mt(a) ? r("x.tomorrow") : t < e ? r("x.overdue") : Y(new Date(t + "T00:00:00"));
    }
    function kt(t) {
        var e = [];
        return t.time && e.push(String(t.time)), e.push(yt(ft(t))), "daily" === t.repeat && e.push(r("x.every.day")), "weekly" === t.repeat && e.push(r("x.every.week")), '<div class="hrow trow' + (t.done ? " done" : "") + '"><button class="tick' + (t.done ? " on" : "") + '" type="button" data-tdone="' + h(t.id) + '" aria-label="' + h(r("x.mark.done")) + '">' + (t.done ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="8.5"/></svg>') + '</button><button class="srow tbody" type="button" data-go="/tasks/edit/' + h(t.id) + '"><span class="txt"><b>' + h(String(t.title || "")) + "</b><span>" + h(e.join(" · ")) + "</span></span>" + (2 === t.pri ? '<span class="chip warn">' + r("x.important") + "</span>" : "") + "</button></div>";
    }
    function wt(t, e) {
        return e.length ? '<div class="sgroup"><h2>' + h(t) + " (" + e.length + ")</h2>" + e.map(kt).join("") + "</div>" : "";
    }
    async function xt(t) {
        var e = null;
        if (t) {
            for (var a = await gt(), n = 0; n < a.length; n++) a[n].id === t && (e = a[n]);
            if (!e) return ee("/tasks", r("x.task")) + '<div class="sgroup"><div class="srow static"><span class="txt"><b>' + r("x.that.task.is.gone") + "</b><span>" + r("x.it.may.have.been") + "</span></span></div></div>";
        }
        var i = e ? ft(e) : tt(), s = e && e.repeat || "none", o = e && e.pri || 1;
        function l(t, e, a) {
            return '<option value="' + t + '"' + (String(a) === t ? " selected" : "") + ">" + h(e) + "</option>";
        }
        return ee("/tasks", r(t ? "x.edit.task" : "x.new.task")) + '<div class="sgroup"><div class="srow static" style="display:block"><div class="field"><label for="tkTitle">' + r("x.what.needs.doing") + '</label><input class="input" id="tkTitle" type="text" maxlength="120" autocomplete="off" value="' + h(e ? String(e.title || "") : "") + '" placeholder="' + h(r("x.for.example.pay.the")) + '"></div><div class="field"><label for="tkDate">' + r("x.date") + '</label><input class="input" id="tkDate" type="date" value="' + h(i) + '"></div><div class="field"><label for="tkTime">' + r("x.time.optional") + '</label><input class="input" id="tkTime" type="time" value="' + h(e && e.time ? String(e.time) : "") + '"></div><div class="field"><label for="tkRep">' + r("x.repeat") + '</label><select class="input" id="tkRep">' + l("none", r("x.only.once"), s) + l("daily", r("x.every.day"), s) + l("weekly", r("x.every.week"), s) + '</select></div><div class="field"><label for="tkPri">' + r("x.how.important") + '</label><select class="input" id="tkPri">' + l("1", r("x.normal"), o) + l("2", r("x.important"), o) + '</select></div><div class="field"><label for="tkNotes">' + r("x.notes.optional") + '</label><textarea class="input" id="tkNotes" rows="3" maxlength="400">' + h(e ? String(e.notes || "") : "") + '</textarea></div><div class="err" id="tkErr"></div><div class="actions"><button class="btn" id="tkSave">' + r("x.save") + "</button>" + (t ? '<button class="btn ghost" id="tkDel">' + r("x.delete") + "</button>" : "") + "</div></div></div>";
    }
    async function St(e) {
        var a = String((u("#tkTitle") || {}).value || "").trim().slice(0, 120), n = u("#tkErr");
        if (a) {
            var i = null;
            if (e) for (var s = await gt(), o = 0; o < s.length; o++) s[o].id === e && (i = s[o]);
            var l = {
                title: a,
                notes: String((u("#tkNotes") || {}).value || "").trim().slice(0, 400),
                due: String((u("#tkDate") || {}).value || ""),
                time: String((u("#tkTime") || {}).value || ""),
                repeat: String((u("#tkRep") || {}).value || "none"),
                pri: Number((u("#tkPri") || {}).value) || 1,
                done: !!i && !!i.done,
                doneAt: i ? String(i.doneAt || "") : "",
                createdAt: i ? String(i.createdAt || "") : (new Date).toISOString()
            };
            await t.store.put("utilities", e || ht + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), "task", l), m(r("x.task.saved")), vt = 0, w("/tasks");
        } else n && (n.textContent = r("x.write.what.needs.doing"));
    }
    async function At(e) {
        for (var a = await gt(), n = null, i = 0; i < a.length; i++) a[i].id === e && (n = a[i]);
        if (n) {
            var s = {
                title: n.title,
                notes: n.notes || "",
                due: ft(n),
                time: n.time || "",
                repeat: n.repeat || "none",
                pri: n.pri || 1,
                createdAt: n.createdAt || ""
            };
            if (n.done) s.done = !1, s.doneAt = ""; else {
                if ("daily" === s.repeat || "weekly" === s.repeat) {
                    var o = "daily" === s.repeat ? 1 : 7, l = s.due ? new Date(s.due + "T00:00:00") : new Date;
                    l.setDate(l.getDate() + o);
                    var c = mt(l);
                    return s.done = !1, s.doneAt = "", s.due = c, await t.store.put("utilities", e, "task", s), vt = 0, m(r("x.dyn.done.next", {
                        day: yt(c)
                    })), void ge();
                }
                s.done = !0, s.doneAt = (new Date).toISOString();
            }
            await t.store.put("utilities", e, "task", s), vt = 0, ge();
        }
    }
    function Mt(e) {
        for (var a = document.querySelectorAll("[data-tdone]"), n = 0; n < a.length; n++) a[n].onclick = function(t) {
            t && (t.preventDefault(), t.stopPropagation()), At(this.getAttribute("data-tdone"));
        };
        var i = u("#tkSave");
        i && (i.onclick = function() {
            St(0 === e.indexOf("/tasks/edit/") ? e.slice(12) : "");
        });
        var s = u("#tkDel");
        s && (s.onclick = function() {
            var a = e.slice(12);
            s.disabled = !0, async function(e) {
                try {
                    await t.store.remove("utilities", e);
                } catch (t) {}
                vt = 0, m(r("x.task.deleted")), w("/tasks");
            }(a);
        });
    }
    var Pt = "https://itsdolihemant.github.io/YugTools/", Ct = [ {
        id: "finance",
        name: "Yug Finance Manager",
        cat: "money",
        route: "/tool/finance",
        d: "Accounts, budget, goals, lend and borrow",
        h: "खाते, बजट, लक्ष्य, उधार और कर्ज़"
    }, {
        id: "worktime",
        name: "WorkTime Pro",
        cat: "money",
        route: "/tool/worktime",
        d: "Attendance, overtime and salary",
        h: "हाज़िरी, ओवरटाइम और सैलरी"
    }, {
        id: "roomledgerx",
        name: "RoomLedgerX",
        cat: "money",
        url: Pt + "roomledgerx/",
        d: "Hostel and PG rent ledger",
        h: "हॉस्टल और PG का किराया हिसाब"
    }, {
        id: "emi",
        name: "EMI Calculator",
        cat: "money",
        url: Pt + "emi-calculator/",
        d: "Home, car and personal loan EMI",
        h: "होम, कार और पर्सनल लोन की EMI"
    }, {
        id: "sip",
        name: "SIP Calculator",
        cat: "money",
        url: Pt + "sip-calculator/",
        d: "Mutual fund returns over time",
        h: "म्यूचुअल फंड का रिटर्न"
    }, {
        id: "yugpdf",
        name: "YugPDF",
        cat: "pdf",
        route: "/tool/yugpdf",
        d: "Read, join and edit PDFs on the phone",
        h: "फ़ोन पर PDF पढ़ें, जोड़ें और बदलें"
    }, {
        id: "compress",
        name: "Compress PDF",
        cat: "pdf",
        url: Pt + "compress-pdf/",
        d: "Make a PDF file smaller",
        h: "PDF का साइज़ छोटा करें"
    }, {
        id: "merge",
        name: "Merge PDF",
        cat: "pdf",
        url: Pt + "merge-pdf/",
        d: "Join several PDFs into one",
        h: "कई PDF को एक में जोड़ें"
    }, {
        id: "unlock",
        name: "Unlock PDF",
        cat: "pdf",
        url: Pt + "unlock-pdf/",
        d: "Remove a PDF password you know",
        h: "अपना जाना-पहचाना PDF पासवर्ड हटाएँ"
    }, {
        id: "protect",
        name: "Protect PDF",
        cat: "pdf",
        url: Pt + "protect-pdf/",
        d: "Put a password on a PDF",
        h: "PDF पर पासवर्ड लगाएँ"
    }, {
        id: "pdf2jpg",
        name: "PDF to JPG",
        cat: "pdf",
        url: Pt + "pdf-to-jpg/",
        d: "Turn PDF pages into JPG images",
        h: "PDF के पन्नों को JPG बनाएँ"
    }, {
        id: "resume",
        name: "YugResume Builder",
        cat: "pdf",
        route: "/resume",
        d: "Build a resume and download it as PDF",
        h: "रिज़्यूमे बनाएँ और PDF में डाउनलोड करें"
    }, {
        id: "signature",
        name: "Digital Signature Pad",
        cat: "pdf",
        url: Pt + "digital-signature/",
        d: "Draw a signature and save it as PNG",
        h: "हस्ताक्षर बनाकर PNG में सेव करें"
    }, {
        id: "imagepro",
        name: "YugImage Pro",
        cat: "images",
        url: Pt + "image-pro/",
        d: "Resize, compress, crop and convert",
        h: "साइज़, कंप्रेस, क्रॉप और कन्वर्ट"
    }, {
        id: "exif",
        name: "Yug EXIF Wiper",
        cat: "images",
        url: Pt + "exif-wiper/",
        d: "Remove location and camera data from photos",
        h: "फ़ोटो से लोकेशन और कैमरा जानकारी हटाएँ"
    }, {
        id: "textpro",
        name: "Yug Text Pro",
        cat: "text",
        url: Pt + "yug-text-pro/",
        d: "Word count and text tools",
        h: "शब्द गिनती और टेक्स्ट टूल"
    }, {
        id: "roman",
        name: "Roman to Devanagari",
        cat: "text",
        url: Pt + "roman-devanagari/",
        d: "Type Hindi in English letters",
        h: "अंग्रेज़ी अक्षरों में हिंदी लिखें"
    }, {
        id: "calculator",
        name: "Yug Calculator",
        cat: "utility",
        route: "/calculator",
        d: "Everyday calculator",
        h: "रोज़ का कैलकुलेटर"
    }, {
        id: "unit",
        name: "Unit Converter",
        cat: "utility",
        url: Pt + "unit-converter/",
        d: "Length, weight and temperature",
        h: "लंबाई, वज़न और तापमान"
    }, {
        id: "qr",
        name: "Yug QR Pro",
        cat: "utility",
        url: Pt + "qr-pro/",
        d: "QR codes for links, WiFi and phone",
        h: "लिंक, WiFi और फ़ोन के QR कोड"
    }, {
        id: "age",
        name: "Age Calculator",
        cat: "utility",
        url: Pt + "age-calculator/",
        d: "Exact age in years, months and days",
        h: "साल, महीने और दिन में पूरी उम्र"
    }, {
        id: "securezip",
        name: "Yug Secure Zip",
        cat: "utility",
        url: Pt + "secure-zip/",
        d: "Password-protected ZIP with AES",
        h: "AES पासवर्ड वाली ZIP फ़ाइल"
    }, {
        id: "speedtest",
        name: "Yug Speed Test",
        cat: "utility",
        url: Pt + "speed-test/",
        d: "Internet speed and ping",
        h: "इंटरनेट की स्पीड और पिंग"
    }, {
        id: "battery",
        name: "Battery Health Pro",
        cat: "utility",
        url: Pt + "battery-health/",
        d: "Battery health check in the browser",
        h: "ब्राउज़र में बैटरी हेल्थ की जाँच"
    }, {
        id: "growth",
        name: "Website Growth Tools",
        cat: "utility",
        url: Pt + "website-growth-tools/",
        d: "Meta tags, sitemap and robots.txt",
        h: "मेटा टैग, साइटमैप और robots.txt"
    }, {
        id: "contacts",
        name: "YugContacts",
        cat: "utility",
        route: "/utilities/contacts",
        d: "Contacts and groups",
        h: "संपर्क और ग्रुप"
    }, {
        id: "calendar",
        name: "YugCalendar",
        cat: "utility",
        route: "/utilities/calendar",
        d: "Calendar with panchang",
        h: "कैलेंडर और पंचांग"
    }, {
        id: "notes",
        name: "Empty Diary",
        cat: "daily",
        route: "/notes",
        d: "Private diary and notes",
        h: "निजी डायरी और नोट्स"
    }, {
        id: "health",
        name: "Health & Fitness",
        cat: "health",
        route: "/tool/health",
        d: "Steps, food, sleep and reminders",
        h: "कदम, खाना, नींद और रिमाइंडर"
    }, {
        id: "vault",
        name: "YugTools Vault",
        cat: "security",
        route: "/vault",
        d: "Passwords and private notes, locked",
        h: "पासवर्ड और निजी नोट्स, ताले में"
    }, {
        id: "yugmind",
        name: "YugMind AI",
        cat: "ai",
        route: "/tool/yugmind",
        d: "On-device answers, Gemini with your key",
        h: "फ़ोन पर जवाब, आपकी चाबी से Gemini"
    } ], Dt = [ [ "money", "Money", "पैसा" ], [ "pdf", "PDF and documents", "PDF और दस्तावेज़" ], [ "images", "Photos and images", "फ़ोटो और तस्वीरें" ], [ "text", "Text", "टेक्स्ट" ], [ "utility", "Utilities", "काम के टूल" ], [ "daily", "Daily use", "रोज़मर्रा" ], [ "health", "Health", "सेहत" ], [ "security", "Security", "सुरक्षा" ], [ "ai", "AI", "AI" ] ], Lt = "ylp_hub_fav", Tt = "ylp_hub_recent";
    function Nt(t) {
        try {
            var e = JSON.parse(localStorage.getItem(t) || "[]");
            return Array.isArray(e) ? e : [];
        } catch (t) {
            return [];
        }
    }
    function Et(t) {
        for (var e = 0; e < Ct.length; e++) if (Ct[e].id === t) return Ct[e];
        return null;
    }
    function Ot(t) {
        try {
            var e = Nt(Tt).filter(function(e) {
                return e !== t;
            });
            e.unshift(t), localStorage.setItem(Tt, JSON.stringify(e.slice(0, 6)));
        } catch (t) {}
    }
    function Ft(t) {
        var e = Nt(Lt), a = e.indexOf(t);
        a >= 0 ? e.splice(a, 1) : e.push(t);
        try {
            localStorage.setItem(Lt, JSON.stringify(e));
        } catch (t) {}
    }
    function It(t, e, a) {
        return e.length ? '<div class="sgroup hubgroup"><h2>' + h(t) + "</h2>" + e.map(function(t) {
            return function(t, e) {
                var a = t.url ? '<span class="chip mute">' + r("x.web") + "</span>" : '<span class="chip ok">' + r("x.in.app") + "</span>", n = E("extra.hub." + t.id, N(t.d, t.h)), i = (t.name + " " + t.d + " " + t.h + " " + n).toLowerCase();
                return '<div class="hrow"><button class="srow hitem" type="button" data-hub="' + t.id + '" data-name="' + h(i) + '"><span class="txt"><b>' + h(t.name) + "</b><span>" + h(n) + "</span></span>" + a + '</button><button class="hstar' + (e ? " on" : "") + '" type="button" data-fav="' + t.id + '" aria-pressed="' + (e ? "true" : "false") + '" aria-label="' + h(r("x.favourite")) + '"><svg viewBox="0 0 24 24" fill="' + (e ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.6l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.9-5.4 2.9 1-6L3.3 10l6-.9z"/></svg></button></div>';
            }(t, a.indexOf(t.id) >= 0);
        }).join("") + "</div>" : "";
    }
    function _t(t) {
        var e = String(t || "").split("-"), a = Number(e[1]) - 1;
        return a >= 0 && a < 12 ? r("x.mon." + a) + " '" + String(e[0] || "").slice(2) : String(t || "");
    }
    function Yt(t, e, a) {
        return '<div class="srow static"><span class="txt"><b>' + h(t) + "</b>" + (a ? "<span>" + h(a) + "</span>" : "") + '</span><span class="insval tnum">' + h(e) + "</span></div>";
    }
    var Ht = {};
    async function Bt() {
        try {
            await re();
        } catch (t) {}
        var t = null;
        try {
            t = oe();
        } catch (t) {}
        var e, a = q(t), n = ie && ie.months || {}, i = !(!ie || !ie.has), s = te(r("insights.title"), r("x.real.numbers.from.your"));
        e = i ? Yt(r("x.income.this.month"), g(ie.income)) + Yt(r("x.spent.this.month"), g(ie.expense)) + Yt(r("x.saved.this.month"), g(Number(ie.income) - Number(ie.expense))) : '<div class="srow static"><span class="txt"><b>' + h(r("x.nothing.in.finance.yet2")) + "</b><span>" + h(r("x.add.an.entry.in")) + "</span></span></div>", s += '<div class="sgroup"><h2>' + r("x.money.this.month") + "</h2>" + e + Yt(r("x.total.net.worth2"), g(a.netWorth), r("x.cash") + g(a.cashBalance) + " · " + r("x.bank") + g(a.bankBalance)) + "</div>";
        for (var o = function(t) {
            for (var e = [], a = new Date, n = 0; n < t; n++) e.push(a.getFullYear() + "-" + String(a.getMonth() + 1).padStart(2, "0")), a.setDate(1), a.setMonth(a.getMonth() - 1);
            return e.reverse();
        }(6), l = !1, c = "", d = 1, u = 0; u < o.length; u++) {
            var p = n[o[u]] || {
                income: 0,
                expense: 0
            };
            (Number(p.income) || Number(p.expense)) && (l = !0), d = Math.max(d, Number(p.income) || 0, Number(p.expense) || 0);
        }
        if (l) {
            for (var v = 0; v < o.length; v++) {
                var m = n[o[v]] || {
                    income: 0,
                    expense: 0
                }, f = Number(m.income) || 0, b = Number(m.expense) || 0;
                c += '<div class="insm"><span class="insm-k">' + h(_t(o[v])) + '</span><span class="insm-bars"><span class="insm-bar in" style="width:' + Math.round(f / d * 100) + '%"></span><span class="insm-bar out" style="width:' + Math.round(b / d * 100) + '%"></span></span><span class="insm-v tnum">' + h(nt(f)) + " / " + h(nt(b)) + "</span></div>";
            }
            s += '<div class="sgroup"><h2>' + r("x.last.six.months") + "</h2>" + c + '<div class="srow static"><span class="txt"><span>' + h(r("x.green.is.income.red")) + "</span></span></div></div>";
        } else s += '<div class="sgroup"><h2>' + r("x.last.six.months") + '</h2><div class="srow static"><span class="txt"><b>' + h(r("x.no.months.to.compare")) + "</b><span>" + h(r("x.it.fills.in.as")) + "</span></span></div></div>";
        var y = null;
        try {
            y = at();
        } catch (t) {
            y = null;
        }
        s += '<div class="sgroup"><h2>' + r("x.work.this.month") + "</h2>" + (y && y.any ? Yt(r("x.duty.days"), String(y.duty)) + Yt(r("x.overtime"), String(y.ot) + E("extra.hour", " h")) + Yt(r("x.salary.so.far"), g(y.amount)) : '<div class="srow static"><span class="txt"><b>' + h(r("x.no.attendance.marked.this")) + "</b><span>" + h(r("x.mark.duty.in.worktime2")) + "</span></span></div>") + "</div>";
        var k = [];
        try {
            k = await gt();
        } catch (t) {
            k = [];
        }
        for (var w = 0, x = 0, S = Date.now(), A = 0; A < k.length; A++) {
            var M = k[A];
            if (M.done) {
                if (M.doneAt) {
                    var P = new Date(M.doneAt).getTime();
                    !isNaN(P) && S - P < 6048e5 && x++;
                }
            } else w++;
        }
        s += '<div class="sgroup"><h2>' + r("x.tasks") + "</h2>" + (k.length ? Yt(r("x.open.now"), String(w)) + Yt(r("x.done.in.the.last"), String(x)) : '<div class="srow static"><span class="txt"><b>' + h(r("x.no.tasks.yet2")) + "</b><span>" + h(r("x.add.one.in.tasks")) + "</span></span></div>") + "</div>";
        var C = null;
        try {
            C = window.YLP_HEALTH && window.YLP_HEALTH.dash ? window.YLP_HEALTH.dash() : null;
        } catch (t) {
            C = null;
        }
        var D = [];
        try {
            D = window.YLP_HEALTH && window.YLP_HEALTH.upcoming && window.YLP_HEALTH.upcoming(1) || [];
        } catch (t) {
            D = [];
        }
        var L = "";
        return C && C.weight && (L += Yt(r("x.latest.weight"), String(C.weight) + E("extra.kg", " kg"), C.date || "")), C && C.bmi && (L += Yt(r("x.bmi"), String(C.bmi), C.bmiWord || "")), D.length && (L += Yt(r("x.next.reminder"), D[0].time + " " + ot(D[0].at), String(D[0].title || ""))), s += '<div class="sgroup"><h2>' + r("x.health") + "</h2>" + (L || '<div class="srow static"><span class="txt"><b>' + h(r("x.nothing.recorded.yet")) + "</b><span>" + h(r("x.weight.bmi.and.reminders")) + "</span></span></div>") + "</div>";
    }
    var jt = "ylp_gemini_key";
    function qt() {
        try {
            return String(localStorage.getItem(jt) || "");
        } catch (t) {
            return "";
        }
    }
    function Rt() {
        var a, n = d.settings || t.settings.defaults, i = [ "INR", "USD", "EUR" ].map(function(t) {
            return '<option value="' + t + '"' + (n.currency === t ? " selected" : "") + ">" + t + "</option>";
        }).join(""), s = [ "dmy", "mdy", "ymd" ].map(function(t) {
            var e = r("dmy" === t ? "x.day.month.year" : "mdy" === t ? "x.month.day.year" : "x.year.month.day");
            return '<option value="' + t + '"' + (String(n.dateFmt || "dmy") === t ? " selected" : "") + ">" + h(e) + "</option>";
        }).join(""), o = [ "24h", "12h" ].map(function(t) {
            var e = r("24h" === t ? "x.24.hour.18.30" : "x.12.hour.6.30");
            return '<option value="' + t + '"' + (String(n.timeFmt || "24h") === t ? " selected" : "") + ">" + h(e) + "</option>";
        }).join(""), l = [ [ "home", r("x.home") ], [ "tools", r("x.tools") ], [ "insights", r("x.insights") ] ].map(function(t) {
            return '<option value="' + t[0] + '"' + (String(n.landing || "home") === t[0] ? " selected" : "") + ">" + h(t[1]) + "</option>";
        }).join(""), c = [ 1, 5, 10, 15, 0 ].map(function(t) {
            var e = 0 === t ? r("general.never") : 1 === t ? r("general.minute") : r("general.minutes", {
                n: t
            });
            return '<option value="' + t + '"' + (Number(n.autolockMin) === t ? " selected" : "") + ">" + e + "</option>";
        }).join("");
        return ee("/settings", r("general.title")) + '<div class="sgroup"><h2>' + r("general.you") + '</h2><div class="srow static" style="display:block"><div class="field" style="margin:0 0 4px"><label for="gName">' + r("general.name") + '</label><input class="input" id="gName" type="text" autocomplete="off" value="' + h(n.name) + '" placeholder="' + h(r("general.namePlaceholder")) + '"><div class="hint">' + r("general.nameHint") + '</div></div></div><div class="srow static" style="display:block"><div class="field" style="margin:0"><label>' + r("photo.title") + '</label><div class="pf-row"><span class="pf-prev" id="pfPrev" aria-hidden="true"></span><span class="pf-btns"><button class="btn ghost" type="button" id="pfPick">' + r("photo.choose") + '</button><button class="btn ghost pf-clear" type="button" id="pfClear">' + r("photo.remove") + '</button></span><input type="file" id="pfFile" accept="image/*" style="display:none"></div><div class="hint">' + r("photo.hintShort") + '</div></div></div><div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gBday">' + r("general.birthday") + '</label><input class="input" id="gBday" type="date" value="' + h(n.birthday || "") + '"><div class="hint">' + r("general.birthdayHint") + '</div></div></div><div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gCur">' + r("general.currency") + '</label><select class="select" id="gCur">' + i + '</select></div></div></div><div class="sgroup"><h2>' + r("general.look") + '</h2><div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gLang">' + r("general.language") + '</label><select class="select" id="gLang">' + (a = n.lang, e.locales.map(function(t) {
            var e = "ready" === t.status, n = t.native + " — " + t.english + (e ? "" : " (" + r("general.langPlanned") + ")");
            return '<option value="' + t.code + '"' + (a === t.code ? " selected" : "") + (e ? "" : " disabled") + ">" + h(n) + "</option>";
        }).join("") + '</select><div class="hint">') + r("general.languageHint") + '</div></div></div><div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gDateFmt">' + r("x.date.format") + '</label><select class="select" id="gDateFmt">' + s + '</select></div></div><div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gTimeFmt">' + r("x.time.format") + '</label><select class="select" id="gTimeFmt">' + o + '</select></div></div><div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gLand">' + r("x.opens.on") + '</label><select class="select" id="gLand">' + l + '</select><div class="hint">' + r("x.the.screen.the.app") + '</div></div></div></div><div class="sgroup"><h2>' + r("general.security") + '</h2><div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gLock">' + r("general.autolock") + '</label><select class="select" id="gLock">' + c + '</select><div class="hint">' + r("general.autolockHint") + '</div></div></div><div class="actions"><button class="btn" id="gSave">' + r("common.save") + "</button></div>";
    }
    var Gt = [ [ "networth", "Total net worth", "कुल संपत्ति" ], [ "money", "Income and expense", "आय और खर्च" ], [ "lend", "Lent and borrowed", "उधार और कर्ज़" ], [ "reminder", "Upcoming reminder", "आने वाला रिमंडर" ], [ "invest", "Investments", "निवेश" ], [ "tasks", "Today's tasks", "आज के काम" ], [ "work", "WorkTime", "वर्कटाइम" ], [ "special", "Today special", "आज का विशेष" ], [ "weather", "Weather and air", "मौसम और हवा" ], [ "quick", "Quick access", "त्वरित पहुँच" ], [ "goals", "Goals", "लक्ष्य" ], [ "storage", "Storage", "स्टोरेज" ] ];
    function Vt() {
        var t = d.settings && d.settings.dashHidden || [];
        return Array.isArray(t) ? t : [];
    }
    function zt(t) {
        return Vt().indexOf(t) < 0;
    }
    var Wt = 2, Jt = 25e4, Ut = "ylp_last_backup";
    function Xt(t) {
        return /^(ylp_|yug_|yuglife_|yugtools\.|yg_|wtp_|empty_diary_)/.test(String(t || ""));
    }
    function Qt() {
        var t = [];
        try {
            for (var e = 0; e < localStorage.length; e++) {
                var a = localStorage.key(e);
                a && t.push(a);
            }
        } catch (t) {}
        return t;
    }
    function Kt() {
        var t, e, a, n = null;
        try {
            n = JSON.parse(localStorage.getItem(Ut) || "null");
        } catch (t) {
            n = null;
        }
        return n && n.at ? '<div class="sgroup"><h2>' + r("x.last.backup") + '</h2><div class="srow static"><span class="txt"><b>' + h((t = n.at, e = new Date(t), a = function(t) {
            return (t < 10 ? "0" : "") + t;
        }, e.getDate() + "/" + a(e.getMonth() + 1) + "/" + e.getFullYear() + " " + a(e.getHours()) + ":" + a(e.getMinutes()))) + "</b><span>" + h(r("x.dyn.records", {
            records: n.records,
            depts: n.depts,
            keys: n.keys
        })) + '</span></span><span class="chip ok">' + r("x.made") + "</span></div>" + (n.name ? '<div class="srow static"><span class="txt"><b>' + h(n.name) + "</b><span>" + r("x.the.file.was.saved") + "</span></span></div>" : "") + "</div>" : "";
    }
    function Zt() {
        var e = u("#bkMake");
        e && (e.onclick = async function() {
            var a = String((u("#bkPw") || {}).value || ""), n = String((u("#bkPw2") || {}).value || ""), i = u("#bkErr");
            function s(t) {
                i && (i.textContent = t);
            }
            if (a.length < 8) s(r("x.use.at.least.8")); else if (a === n) {
                s(""), e.disabled = !0, e.textContent = r("x.sealing.the.file");
                try {
                    var o = await async function() {
                        for (var e = {}, a = 0, n = 0, i = 0; i < t.STORES.length; i++) {
                            var s = t.STORES[i], o = [];
                            try {
                                o = await t.store.all(s);
                            } catch (t) {
                                o = [];
                            }
                            for (var r = [], l = 0; l < o.length; l++) {
                                var c = o[l];
                                c && !c.corrupt && void 0 !== c.data && r.push({
                                    id: c.id,
                                    type: c.type,
                                    createdAt: c.createdAt,
                                    updatedAt: c.updatedAt,
                                    data: c.data
                                });
                            }
                            r.length && (e[s] = r, a += r.length, n++);
                        }
                        for (var d = {}, u = Qt(), p = 0; p < u.length; p++) if (Xt(u[p])) try {
                            d[u[p]] = localStorage.getItem(u[p]);
                        } catch (t) {}
                        return {
                            payload: {
                                app: "YugLifeOS-Pro",
                                format: Wt,
                                createdAt: (new Date).toISOString(),
                                stores: e,
                                local: d
                            },
                            total: a,
                            depts: n,
                            localKeys: Object.keys(d).length
                        };
                    }(), l = await async function(e, a) {
                        var n = t.util.b64e(t.util.randomBytes(16)), i = await t.crypto.kekFromPin(a, n, Jt), s = (new TextEncoder).encode(JSON.stringify(e)), o = await t.crypto.encryptBytes(i, s);
                        return {
                            yuglife: Wt,
                            createdAt: e.createdAt,
                            kdf: {
                                alg: "PBKDF2-SHA256",
                                iters: Jt,
                                salt: n
                            },
                            iv: o.iv,
                            ct: o.ct
                        };
                    }(o.payload, a), c = "YugLife-backup-" + function(t) {
                        function e(t) {
                            return (t < 10 ? "0" : "") + t;
                        }
                        return t.getFullYear() + "-" + e(t.getMonth() + 1) + "-" + e(t.getDate()) + "-" + e(t.getHours()) + e(t.getMinutes());
                    }(new Date) + ".json", d = new Blob([ JSON.stringify(l) ], {
                        type: "application/json"
                    }), p = URL.createObjectURL(d);
                    var savedNative = false, savedPath = "", savedWhy = "", hasBridge = !!(window.YugNative && window.YugNative.call);
                    try {
                        if (hasBridge) {
                            var bres = JSON.parse(window.YugNative.call("saveBackup", JSON.stringify({ name: c, text: JSON.stringify(l) })) || "{}");
                            if (bres && bres.saved && bres.verified) { savedNative = true; savedPath = bres.folder + "/" + bres.name + " (" + bres.bytes + " bytes)"; try { localStorage.setItem("ylpLastBackup", JSON.stringify(bres)); } catch (e2) {} }
                            else { savedWhy = (bres && bres.why) || "the phone did not confirm the file"; }
                        }
                    } catch (e3) { savedWhy = String(e3); }
                    if (!savedNative && !hasBridge) {
                        var h = document.createElement("a");
                        h.href = p, h.download = c, document.body.appendChild(h), h.click(), setTimeout(function() {
                            try {
                                URL.revokeObjectURL(p), h.remove();
                            } catch (t) {}
                        }, 5e3);
                    }
                    try {
                        localStorage.setItem(Ut, JSON.stringify({
                            at: Date.now(),
                            records: o.total,
                            depts: o.depts,
                            keys: o.localKeys,
                            name: c
                        }));
                    } catch (t) {}
                    if (savedNative) {
                        m(r("x.dyn.backup.made", { name: c }));
                        m(savedPath);
                    } else if (hasBridge) {
                        m(r("x.the.backup.could.not") + (savedWhy ? " (" + savedWhy + ")" : ""));
                    } else {
                        m(r("x.dyn.backup.made", { name: c }));
                    }
                    ge();
                } catch (t) {
                    s(r("x.the.backup.could.not")), e.disabled = !1, e.textContent = r("x.create.backup.file");
                }
            } else s(r("x.the.two.passwords.are"));
        });
        var a = null, n = u("#bkGo");
        n && (n.onclick = async function() {
            var e = (u("#bkFile") || {}).files, i = String((u("#bkPwR") || {}).value || ""), s = u("#bkErrR");
            function o(t) {
                s && (s.textContent = t);
            }
            if (e && e[0]) if (i) {
                o(""), n.disabled = !0, n.textContent = r("x.opening.the.file");
                try {
                    var l = await (p = e[0], new Promise(function(t, e) {
                        var a = new FileReader;
                        a.onload = function() {
                            t(String(a.result || ""));
                        }, a.onerror = function() {
                            e(a.error || new Error("read"));
                        }, a.readAsText(p);
                    })), c = JSON.parse(l);
                    a = await async function(e, a) {
                        if (!e || e.yuglife !== Wt || !e.kdf || !e.ct) throw new Error("format");
                        var n = Number(e.kdf.iters) || Jt, i = await t.crypto.kekFromPin(a, e.kdf.salt, n), s = await t.crypto.decryptBytes(i, {
                            iv: e.iv,
                            ct: e.ct
                        });
                        return JSON.parse((new TextDecoder).decode(s));
                    }(c, i);
                    var d = u("#bkConfirm");
                    d && (d.hidden = !1), m(r("x.file.opened.confirm.below"));
                } catch (t) {
                    a = null, o(r("x.that.file.did.not"));
                }
                var p;
                n.disabled = !1, n.textContent = r("x.open.this.backup");
            } else o(r("x.type.the.password.of")); else o(r("x.choose.the.backup.file"));
        });
        var i = u("#bkYes");
        i && (i.onclick = async function() {
            if (a) {
                i.disabled = !0, i.textContent = r("x.restoring");
                try {
                    var e = await async function(e) {
                        if (!e || "YugLifeOS-Pro" !== e.app || !e.stores) throw new Error("format");
                        for (var a = Object.keys(e.stores), n = 0, i = 0; i < a.length; i++) {
                            var s = a[i];
                            if (!(t.STORES.indexOf(s) < 0)) {
                                var o = [];
                                try {
                                    o = await t.store.all(s);
                                } catch (t) {
                                    o = [];
                                }
                                for (var r = 0; r < o.length; r++) try {
                                    await t.store.remove(s, o[r].id);
                                } catch (t) {}
                                for (var l = e.stores[s] || [], c = 0; c < l.length; c++) {
                                    var d = l[c];
                                    d && d.id && (await t.store.put(s, d.id, d.type, d.data), n++);
                                }
                            }
                        }
                        for (var u = e.local || {}, p = Qt(), h = 0; h < p.length; h++) if (Xt(p[h]) && !Object.prototype.hasOwnProperty.call(u, p[h])) try {
                            localStorage.removeItem(p[h]);
                        } catch (t) {}
                        for (var v in u) if (Object.prototype.hasOwnProperty.call(u, v)) try {
                            localStorage.setItem(v, u[v]);
                        } catch (t) {}
                        return {
                            records: n,
                            stores: a.length
                        };
                    }(a);
                    m(r("x.dyn.restored", {
                        n: e.records
                    })), setTimeout(function() {
                        location.reload();
                    }, 1e3);
                } catch (t) {
                    i.disabled = !1, i.textContent = r("x.yes.replace.this.device");
                    var n = u("#bkErrR");
                    n && (n.textContent = r("x.the.restore.stopped.part"));
                }
            }
        });
    }
    function $t(t) {
        var a = e.get(), n = window.YM_POLICY || {}, i = n[a] && n[a][t] || n.en && n.en[t] || "";
        return ee("/more", r("legal." + t)) + '<div class="legal">' + i + '</div><p class="foot">' + r("legal.note") + "</p>";
    }
    function te(t, e) {
        return '<div class="viewhead"><h1>' + h(t) + "</h1></div>" + (e ? '<p class="lead">' + h(e) + "</p>" : "");
    }
    function ee(t, e) {
        return '<div class="viewhead"><button class="back" data-go="' + t + '" aria-label="' + h(r("common.back")) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button><h1>' + h(e) + "</h1></div>";
    }
    function ae(t, e, a) {
        return '<button class="srow" data-go="' + t + '"><span class="txt"><b>' + h(e) + "</b><span>" + h(a) + '</span></span><span class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></span></button>';
    }
    function ne(t) {
        return 0 === t.indexOf("/finance") || "/tool/finance" === t;
    }
    a && a.init && a.init({
        esc: h,
        money: g,
        t: r,
        toast: m,
        go: w,
        head: te,
        backHead: ee,
        srow: ae,
        empty: lt,
        rerender: function() {
            ge();
        }
    });
    var ie = {
        at: 0,
        income: 0,
        expense: 0,
        has: !1,
        loading: !1,
        months: {}
    }, se = "yug_finance_v2_data";
    function oe() {
        try {
            var t = localStorage.getItem(se);
            if (!t) return null;
            var e = JSON.parse(t);
            return e && e.mm_transactions ? e : null;
        } catch (t) {
            return null;
        }
    }
    async function re() {
        try {
            var t = oe(), e = {}, a = new Date, n = a.getFullYear() + "-" + String(a.getMonth() + 1).padStart(2, "0"), i = 0, s = 0, o = 0;
            (t && t.mm_transactions || []).forEach(function(t) {
                var a = function(t) {
                    var e = String(null == t ? "" : t).trim();
                    if (!e) return "";
                    var a = e.match(/^(\d{4})-(\d{2})/);
                    if (a) return a[1] + "-" + a[2];
                    if (a = e.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/)) return a[3] + "-" + ("0" + a[2]).slice(-2);
                    var n = new Date(e);
                    return isNaN(n.getTime()) ? "" : n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0");
                }(t.date);
                if (a) {
                    var r = Math.abs(Number(t.amount) || 0), l = "income" === t.type ? "income" : "expense" === t.type ? "expense" : "";
                    l && (e[a] = e[a] || {
                        income: 0,
                        expense: 0
                    }, e[a][l] += r, a === n && ("income" === l ? i += r : s += r, o++));
                }
            }), ie = {
                at: Date.now(),
                income: i,
                expense: s,
                has: o > 0,
                loading: !1,
                months: e
            };
        } catch (t) {
            ie = {
                at: Date.now(),
                income: 0,
                expense: 0,
                has: !1,
                loading: !1,
                months: {}
            };
        }
    }
    async function le() {
        try {
            if (localStorage.getItem(se)) return;
            var e = await t.store.get("finance", "db"), a = e && e.data && e.data.db;
            if (!a) return;
            localStorage.setItem(se, JSON.stringify(a));
        } catch (t) {}
    }
    function ce(t) {
        var e = document.getElementById("finFrame");
        if (e && e.contentWindow) try {
            e.contentWindow.postMessage(t, "*");
        } catch (t) {}
    }
    function de(t) {
        return 0 === t.indexOf("/vault") || "/tool/vault" === t;
    }
    function ue(t) {
        return 0 === t.indexOf("/calculator") || "/tool/calculator" === t;
    }
    function pe(t) {
        return 0 === t.indexOf("/notes") || "/tool/notes" === t;
    }
    function he(t) {
        return "/tool/health" === t || 0 === t.indexOf("/health");
    }
    function ve(t) {
        return 0 === t.indexOf("/utilities") || "/tool/utilities" === t;
    }
    function me(t) {
        return 0 === t.indexOf("/resume") || "/tool/resume" === t;
    }
    async function ge() {
        if (t.lock.isUnlocked()) {
            d.finMigrated || (d.finMigrated = !0, le().then(function() {
                re().then(function() {
                    "/home" === k() && ge();
                });
            }));
            var a = k();
            if (d.route = a, "/home" === a || "/" === a || "" === a) {
                try {
                    window.YLP_HEALTH && window.YLP_HEALTH.refresh && await window.YLP_HEALTH.refresh();
                } catch (t) {}
                !function() {
                    try {
                        var t = window.YLP_HEALTH;
                        Z.health = t && t.dash ? t.dash() : null, Z.reminders = t && t.upcoming && t.upcoming(3) || [];
                    } catch (t) {
                        Z.health = null, Z.reminders = [];
                    }
                    try {
                        var e = $("wtp_single_user_data"), a = e && e.attendance && e.attendance[tt()];
                        Z.work = a ? {
                            status: String(a.status || ""),
                            ot: Number(a.ot) || 0
                        } : null;
                    } catch (t) {
                        Z.work = null;
                    }
                    try {
                        pruneCalendar();
                        var n = $("yuglife_calendar"), i = tt();
                        /* A reminder is not an event. Everything the calendar adds today is a
                           reminder, so it belongs in the reminder card and never in Today Special. */
                        var calAll = Array.isArray(n) ? n : [];
                        var isRem = function(t) {
                            return !t || "event" !== t.type;
                        };
                        var byWhen = function(t, e) {
                            return (et(t.date) + String(t.time || "")).localeCompare(et(e.date) + String(e.time || ""));
                        };
                        var nowHM = new Date().toTimeString().slice(0, 5);
                        Z.events = calAll.filter(function(t) {
                            return t && !isRem(t) && et(t.date) >= i;
                        }).sort(byWhen).slice(0, 1);
                        var calRem = calAll.filter(function(t) {
                            if (!t || !isRem(t)) return false;
                            var dd = et(t.date);
                            if (dd > i) return true;
                            return dd === i && String(t.time || "") >= nowHM;
                        }).sort(byWhen).slice(0, 3).map(function(t) {
                            return {
                                time: String(t.time || ""),
                                at: String(t.date || ""),
                                title: String(t.text || "")
                            };
                        });
                        Z.reminders = (Z.reminders || []).concat(calRem).sort(function(t, e) {
                            return (et(t.at) + String(t.time || "")).localeCompare(et(e.at) + String(e.time || ""));
                        }).slice(0, 3);
                    } catch (t) {
                        Z.events = [];
                    }
                }(), Date.now() - vt > 1500 && async function() {
                    var t = [];
                    try {
                        t = await gt();
                    } catch (e) {
                        t = [];
                    }
                    try { await pruneTasks(t); } catch (e) {}
                    var e = tt(), a = t.filter(function(t) {
                        var a = ft(t);
                        return !t.done && (!a || a <= e);
                    }).sort(bt);
                    Z.tasks = a.slice(0, 3), Z.tasksOpen = a.length, Z.tasksAll = t.length, vt = Date.now();
                    /* hand the phone the full list of nudges for reminders and tasks; the shell
                       only carries out the plan, the wording was decided here */
                    try {
                        window.YLNotify && window.YLNotify.sync(t.filter(function(x) {
                            return x && !x.done;
                        }).map(function(x) {
                            return { id: x.id, title: x.title, due: x.due, time: x.time, done: !!x.done };
                        }));
                    } catch (e) {}
                }().then(function() {
                    "/home" !== k() && "/" !== k() || ge();
                }), async function() {
                    var e = window.YLP_NATIVE;
                    if (e && e.isNative() && !K && (K = !0, !(d.settings || {}).permAsked)) {
                        var a = [ e.CAP.STEPS, e.CAP.LOCATION, e.CAP.NOTIFY ], n = null;
                        try {
                            n = e.askPermissions(a);
                        } catch (t) {
                            n = null;
                        }
                        var i = Object.assign({}, d.settings);
                        i.permAsked = !0, n && n.denied && n.denied.length && (i.permDenied = n.denied.join(","));
                        try {
                            d.settings = await t.settings.save(i);
                        } catch (t) {}
                    }
                }(), G.ready || G.loading ? G.ready && zt("weather") && Q() : U(zt("weather") ? !0 : "off").then(function() {
                    "/home" === k() && ge();
                });
            }
            var n, s, c, v, g, b, x = "";
            "/home" !== a && "/" !== a || setTimeout(j, 0), ne(a) ? x = '<div class="tool-full"><iframe class="tool-full-frame" id="finFrame" src="finance/app.20261215p.html" title="' + h(r("tools.finance")) + '"></iframe><button class="tool-full-back" type="button" data-go="/tools" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">YugLife OS</span></button></div>' : "/home" === a && Date.now() - ie.at > 2e3 && !ie.loading ? (ie.loading = !0, re().then(function() {
                "/home" === k() && ge();
            })) : de(a) ? x = '<div class="tool-full"><iframe class="tool-full-frame" id="vaultFrame" src="vault/index.html" title="' + h(r("tools.vault")) + '"></iframe><button class="tool-full-back" type="button" data-go="/tools" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">YugLife OS</span></button></div>' : pe(a) ? x = '<div class="tool-full"><iframe class="tool-full-frame" id="notesFrame" src="diary/index.html" title="Notes"></iframe><button class="tool-full-back" type="button" data-go="/tools" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">YugLife OS</span></button></div>' : ue(a) ? x = '<div class="tool-full"><iframe class="tool-full-frame" id="calcFrame" src="calculator/index.html" title="Calculator"></iframe><button class="tool-full-back" type="button" data-go="/tools" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">YugLife OS</span></button></div>' : "/tool/worktime" === a || 0 === a.indexOf("/worktime") ? x = '<div class="tool-full"><iframe class="tool-full-frame" id="worktimeFrame" src="site/worktime-pro/index.html" title="WorkTime Pro"></iframe><button class="tool-full-back" type="button" data-go="/tools" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">YugLife OS</span></button></div>' : "/tool/yugmind" === a || 0 === a.indexOf("/yugmind") ? x = '<div class="tool-full"><iframe class="tool-full-frame" id="yugmindFrame" src="site/yugmind-ai/index.html?v=20261221a" title="YugMind AI"></iframe><button class="tool-full-back" type="button" data-go="/tools" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">YugLife OS</span></button></div>' : "/tool/yugpdf" === a || 0 === a.indexOf("/yugpdf") ? x = '<div class="tool-full"><iframe class="tool-full-frame" id="yugpdfFrame" src="site/yugpdf/index.html?v=20261216.115" title="YugPDF"></iframe><button class="tool-full-back" type="button" data-go="/tools" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">YugLife OS</span></button></div>' : !function(t) {
                return "/tool/contacts" === t || "/utilities/contacts" === t || 0 === t.indexOf("/contacts");
            }(a) ? !function(t) {
                return "/tool/calendar" === t || "/utilities/calendar" === t || 0 === t.indexOf("/calendar");
            }(a) ? he(a) && o ? x = await o.view(a) : ve(a) && i ? x = await i.view(a) : me(a) ? x = '<div class="tool-full"><iframe class="tool-full-frame" id="resumeFrame" src="resume-builder/index.html" title="Resume Builder"></iframe><button class="tool-full-back" type="button" data-go="/tools" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">YugLife OS</span></button></div>' : "/home" === a || "/" === a ? x = rt() : "/tasks" === a ? x = await async function() {
                var t = await gt();
                vt = Date.now();
                var e = tt(), a = t.filter(function(t) {
                    return !t.done;
                }).sort(bt), n = t.filter(function(t) {
                    return t.done;
                }).sort(function(t, e) {
                    return String(e.doneAt || "").localeCompare(String(t.doneAt || ""));
                }), i = a.filter(function(t) {
                    var a = ft(t);
                    return a && a < e;
                }), s = a.filter(function(t) {
                    return ft(t) === e;
                }), o = a.filter(function(t) {
                    var a = ft(t);
                    return !a || a > e;
                }), l = ee("/home", r("x.tasks.and.planner")) + '<p class="lead">' + r("x.one.list.for.what") + '</p><div class="actions" style="margin:0 0 14px"><button class="btn" data-go="/tasks/new">' + r("x.add.a.task") + "</button></div>";
                return t.length ? (l += wt(r("x.overdue"), i), l += wt(r("x.today"), s), l += wt(r("x.later"), o), l += wt(r("x.done"), n.slice(0, 20)), a.length || (l += '<p class="foot">' + h(r("x.nothing.left.for.today")) + "</p>"), l) : l += '<div class="sgroup"><div class="srow static"><span class="txt"><b>' + r("x.no.tasks.yet2") + "</b><span>" + r("x.add.the.first.one") + "</span></span></div></div>";
            }() : "/tasks/new" === a ? x = await xt("") : 0 === a.indexOf("/tasks/edit/") ? x = await xt(a.slice(12)) : "/tools" === a ? (b = t.modules.map(function(t) {
                var e = "finance" === t.id || "vault" === t.id || "utilities" === t.id || "resume" === t.id || "notes" === t.id || "calculator" === t.id || "yugmind" === t.id || "worktime" === t.id || "health" === t.id || "yugpdf" === t.id || "hub" === t.id ? '<span class="chip ok">' + r("common.ready") + "</span>" : "next" === t.status ? '<span class="chip warn">' + r("common.next") + "</span>" : '<span class="chip mute">' + r("common.phase", {
                    n: t.phase
                }) + "</span>";
                return '<button class="tcard" data-go="' + ("hub" === t.id ? "/hub" : "/tool/" + t.id) + '"><span class="ticon t-' + (dt[t.id] || "b") + '">' + (ut[t.id] ? '<img class="ticon-img' + (pt[t.id] ? " w" : "") + '" src="' + ut[t.id] + '" alt="" width="24" height="24" loading="lazy" decoding="async">' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ct[t.id] || ct.hub) + "</svg>") + '</span><span class="t"><b>' + h("resume" === t.id ? "YugResume Builder" : r("tools." + t.id)) + "</b><span>" + h(r("tools." + t.id + "Note")) + "</span></span>" + e + "</button>";
            }).join(""), x = te(r("tools.title"), r("tools.lead")) + '<div class="tgrid">' + b + "</div>") : "/hub" === a || "/tool/hub" === a ? x = function() {
                for (var t = Nt(Lt), e = Nt(Tt), a = t.map(Et).filter(Boolean), n = e.map(Et).filter(Boolean).slice(0, 4), i = 0, s = 0; s < Ct.length; s++) Ct[s].url && i++;
                var o = ee("/tools", E("extra.hub.title", "YugTools Hub")) + '<p class="lead">' + E("extra.hub.intro", N("All " + Ct.length + " YugTools tools in one place. " + (Ct.length - i) + " open inside the app and work without internet, " + i + " open as web tools.", "YugTools के सारे " + Ct.length + " टूल एक जगह। " + (Ct.length - i) + " ऐप के अंदर खुलते हैं और बिना इंटरनेट चलते हैं, " + i + " वेब टूल की तरह खुलते हैं।"), {
                    total: Ct.length,
                    offline: Ct.length - i,
                    web: i
                }) + '</p><div class="hsearch"><input class="input" id="hubQ" type="search" autocomplete="off" placeholder="' + h(r("x.search.tools")) + '" aria-label="' + h(r("x.search.tools")) + '"></div>';
                o += It(r("x.favourites"), a, t), o += It(r("x.recently.used"), n, t);
                for (var l = 0; l < Dt.length; l++) {
                    var c = Dt[l][0], d = Ct.filter(function(t) {
                        return t.cat === c;
                    });
                    o += It(E("extra.hub.cat." + c, N(Dt[l][1], Dt[l][2])), d, t);
                }
                return o + '<div class="sgroup" id="hubNone" hidden><div class="srow static"><span class="txt"><b>' + r("x.no.tool.matches.that") + "</b><span>" + r("x.try.a.shorter.word") + "</span></span></div></div>";
            }() : 0 === a.indexOf("/hub/open/") ? (v = a.slice(10), x = (g = Et(v)) && g.url ? '<div class="tool-full"><iframe class="tool-full-frame" id="hubFrame" src="' + g.url + '" title="' + h(g.name) + '"></iframe><button class="tool-full-back" type="button" data-go="/hub" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">YugTools Hub</span></button></div>' : ee("/hub", "YugTools Hub") + '<div class="sgroup"><div class="srow static"><span class="txt"><b>' + r("x.this.tool.opens.inside") + "</b><span>" + r("x.go.back.and.tap") + "</span></span></div></div>") : 0 === a.indexOf("/tool/") ? x = function(e) {
                for (var a = null, n = 0; n < t.modules.length; n++) t.modules[n].id === e && (a = t.modules[n]);
                if (!a) return te(r("tools.unknown"), r("tools.unknownLead")) + '<div class="sgroup"><div class="srow static"><span class="txt"><b>' + r("tools.pick") + "</b><span>" + r("tools.pickNote") + "</span></span></div></div>";
                var i = "next" === a.status ? r("tools.nextUp") : r("common.phase", {
                    n: a.phase
                });
                return '<div class="viewhead"><button class="back" data-go="/tools" aria-label="' + h(r("common.back")) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button><h1>' + h(r("tools." + a.id)) + '</h1></div><p class="lead">' + h(r("tools." + a.id + "Note")) + '</p><div class="sgroup"><h2>' + r("tools.status") + '</h2><div class="srow static"><span class="txt"><b>' + h(i) + "</b><span>" + r("tools.notBuilt") + "</span></span>" + ("next" === a.status ? '<span class="chip warn">' + r("common.next") + "</span>" : '<span class="chip mute">' + r("common.planned") + "</span>") + '</div></div><div class="sgroup"><h2>' + r("tools.willHold") + '</h2><div class="srow static"><span class="txt"><b>' + h(r("tools." + a.id)) + "</b><span>" + h(r("tools." + a.id + "Note")) + "</span></span></div></div>";
            }(a.slice(6)) : "/insights" === a ? x = await Bt() : "/more" === a ? x = te(r("more.title"), r("more.lead")) + '<div class="sgroup"><h2>' + r("more.app") + "</h2>" + ae("/settings", r("more.settings"), r("more.settingsSub")) + ae("/settings/permissions", r("more.permissions"), r("more.permissionsSub")) + ae("/settings/backup", r("more.backup"), r("more.backupSub")) + '</div><div class="sgroup"><h2>' + r("more.info") + "</h2>" + ae("/about", r("more.about"), r("more.aboutSub")) + ae("/privacy", r("more.privacy"), r("more.privacySub")) + ae("/contact", r("more.contact"), r("more.contactSub")) + ae("/settings/about", r("more.appInfo"), r("app.name") + " Pro") + '</div><div class="sgroup"><h2>' + r("more.session") + '</h2><button class="srow" data-act="locknow"><span class="txt"><b>' + r("more.lockNow") + "</b><span>" + r("more.lockNowSub") + '</span></span><span class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></span></button></div>' : "/settings" === a ? x = te(r("settings.title"), r("settings.lead")) + '<div class="sgroup"><h2>' + r("settings.general") + "</h2>" + ae("/settings/general", r("settings.general"), r("settings.generalSub")) + ae("/settings/dashboard", r("x.dashboard"), r("x.which.cards.the.home")) + '</div><div class="sgroup"><h2>' + r("settings.security") + "</h2>" + ae("/settings/security", r("settings.security"), r("settings.securitySub")) + '</div><div class="sgroup"><h2>' + r("x.yugmind.ai") + "</h2>" + ae("/settings/yugmind", r("x.gemini.api.key"), qt() ? r("x.a.key.is.saved2") : r("x.no.key.saved")) + '</div><div class="sgroup"><h2>' + r("settings.device") + "</h2>" + ae("/settings/permissions", r("more.permissions"), r("more.permissionsSub")) + ae("/settings/backup", r("more.backup"), r("x.one.encrypted.file.for")) + '</div><div class="sgroup"><h2>' + r("settings.privacyGroup") + "</h2>" + ae("/settings/privacy", r("privacy.title"), r("more.privacySub")) + ae("/settings/about", r("more.appInfo"), r("app.name") + " Pro") + "</div>" : "/settings/general" === a ? x = Rt() : "/settings/dashboard" === a ? (s = Vt(), 
            c = Gt.map(function(t) {
                var e = s.indexOf(t[0]) < 0;
                return '<div class="srow static"><span class="txt"><b>' + h(E("extra.card." + t[0], N(t[1], t[2]))) + '</b></span><button class="dsw' + (e ? " on" : "") + '" type="button" role="switch" aria-checked="' + (e ? "true" : "false") + '" data-dcard="' + t[0] + '" aria-label="' + h(E("extra.card." + t[0], N(t[1], t[2]))) + '"><span class="dsw-k"></span></button></div>';
            }).join(""), x = ee("/settings", r("x.dashboard")) + '<p class="lead">' + r("x.choose.what.the.home") + '</p><div class="sgroup">' + c + '</div><div class="actions"><button class="btn ghost" id="dashAll">' + r("x.show.all.cards") + "</button></div>") : "/settings/security" === a ? x = ee("/settings", r("security.title")) + '<div class="sgroup"><div class="srow static" id="secBioRow" role="switch"><span class="txt"><b>' + r("x.fingerprint.lock") + '</b><span>' + (bioReady() ? r("x.screen.lock.only") : r("x.fingerprint.setup.first")) + '</span></span><span id="secBioTrack" style="position:relative;display:inline-block;width:56px;height:32px;border-radius:999px;background:' + (bioReady() ? (d.settings && !1 === d.settings.bioLock ? "#CBD5E1" : "#2563EB") : "#E2E8F0") + ';transition:background .15s"><span id="secBioKnob" style="position:absolute;top:3px;left:' + (bioReady() ? (d.settings && !1 === d.settings.bioLock ? "3px" : "25px") : "3px") + ';width:26px;height:26px;border-radius:50%;background:' + (bioReady() ? "#fff" : "#CBD5E1") + ';transition:left .15s;box-shadow:0 1px 3px rgba(15,23,42,.25)"></span></span></div></div>' + '<div class="sgroup"><h2>' + r("security.change") + '</h2><div class="srow static" style="display:block"><div class="field"><label for="cOld">' + r("security.current") + '</label><input class="input" id="cOld" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div><div class="field"><label for="cNew">' + r("security.new") + '</label><input class="input" id="cNew" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div><div class="field" style="margin-bottom:6px"><label for="cNew2">' + r("security.repeat") + '</label><input class="input" id="cNew2" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div><div class="err" id="cErr"></div><div class="actions"><button class="btn" id="cGo">' + r("security.changeBtn") + '</button></div></div></div><div class="sgroup"><h2>' + r("security.recovery") + '</h2><div class="srow static"><span class="txt"><b>' + r("security.recoveryTitle") + "</b><span>" + r("security.recoverySub") + '</span></span></div><div class="srow static" style="display:block"><div class="actions" style="margin:0"><button class="btn ghost" id="rNew">' + r("security.recoveryBtn") + '</button></div><div id="rBox"></div><div class="err" id="rErr"></div></div></div><div class="sgroup"><h2>' + r("security.question") + '</h2><div class="srow static"><span class="txt"><b id="qNow">' + r("common.loading") + "</b><span>" + r("security.questionSub") + '</span></span></div><div class="srow static" style="display:block"><div class="field"><label for="qSel">' + r("security.newQuestion") + '</label><select class="select" id="qSel">' + l().map(function(t, e) {
                return '<option value="' + e + '">' + h(t) + "</option>";
            }).join("") + '</select></div><div class="field" style="margin-bottom:6px"><label for="qAns">' + r("security.answer") + '</label><input class="input" id="qAns" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></div><div class="err" id="qErr"></div><div class="actions"><button class="btn ghost" id="qGo">' + r("security.saveQuestion") + '</button></div></div></div><div class="sgroup"><h2>' + r("security.encryption") + '</h2><div class="kv"><span class="k">' + r("security.algo") + '</span><span class="v">AES-256-GCM</span></div><div class="kv"><span class="k">' + r("security.kdf") + '</span><span class="v">PBKDF2-SHA256, 210,000</span></div><div class="kv"><span class="k">' + r("security.recoveryInfo") + '</span><span class="v">' + r("security.recoveryInfoValue") + '</span></div><div class="kv"><span class="k">' + r("security.storage") + '</span><span class="v">' + r("security.storageValue") + '</span></div></div><div class="sgroup"><h2>' + r("security.danger") + '</h2><button class="srow danger" data-act="erase"><span class="txt"><b>' + r("security.erase") + "</b><span>" + r("security.eraseSub") + '</span></span><span class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></span></button></div>' : "/settings/yugmind" === a ? (n = !!qt(), x = ee("/settings", r("x.yugmind.ai.key")) + '<div class="sgroup"><h2>' + r("x.gemini.api.key") + '</h2><div class="srow static"><span class="txt"><b>' + r("x.status") + "</b><span>" + r(n ? "x.a.key.is.saved" : "x.no.key.saved.internet") + '</span></span><span class="chip ' + (n ? "ok" : "mute") + '">' + r(n ? "x.saved" : "x.none") + '</span></div><div class="srow static" style="display:block"><div class="field"><label for="aiKey">' + r("x.paste.your.gemini.api") + '</label><input class="input" id="aiKey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + (n ? r("x.enter.a.new.key") : "AIza...") + '"><div class="hint">' + r("x.this.key.is.kept") + '</div></div><div class="err" id="aiErr"></div><div class="actions"><button class="btn" id="aiSave">' + r("x.save.key") + "</button>" + (n ? '<button class="btn ghost danger-ghost" id="aiDel">' + r("x.remove.key") + "</button>" : "") + '</div></div></div><div class="sgroup"><h2>' + r("x.what.a.key.changes") + '</h2><div class="srow static"><span class="txt"><b>' + r("x.answers.come.from.google") + "</b><span>" + r("x.with.a.key.saved") + '</span></span></div></div><div class="sgroup"><h2>' + r("x.privacy") + '</h2><div class="srow static"><span class="txt"><b>' + r("x.what.leaves.this.device") + "</b><span>" + r("x.your.questions.go.to") + "</span></span></div></div>") : x = "/settings/permissions" === a ? await async function() {
                var t = window.YLP_NATIVE, e = !(!t || !t.isNative());
                function a(a) {
                    if (!e) return null;
                    try {
                        return t.permission(a) ? "granted" : "denied";
                    } catch (t) {
                        return "unknown";
                    }
                }
                var n = "Notification" in window ? Notification.permission : "unsupported", i = e ? a(t.CAP.NOTIFY) || "unknown" : n, s = "unknown";
                try {
                    s = (await navigator.permissions.query({
                        name: "geolocation"
                    })).state;
                } catch (t) {}
                e && (s = a(t.CAP.LOCATION) || "unknown");
                var o = e ? a(t.CAP.STEPS) || "unknown" : "app";
                function l(t) {
                    return "granted" === t ? '<span class="chip ok">' + r("x.allowed") + "</span>" : "denied" === t ? '<span class="chip mute">' + r("x.not.allowed") + "</span>" : "prompt" === t || "default" === t || "unknown" === t ? '<span class="chip warn">' + r("x.not.asked.yet") + "</span>" : "app" === t ? '<span class="chip mute">' + r("x.in.the.app") + "</span>" : '<span class="chip mute">' + r("x.not.available.here") + "</span>";
                }
                function c(t, e, a) {
                    return '<div class="srow static"><span class="txt"><b>' + h(t) + "</b><span>" + h(e) + "</span></span>" + a + "</div>";
                }
                function u(t, e) {
                    return '<div class="srow static" style="display:block"><div class="actions" style="margin:0"><button class="btn ghost small" id="' + t + '">' + h(e) + "</button></div></div>";
                }
                function p() {
                    return '<div class="srow static" style="display:block"><div class="hint" style="margin:0">' + h(r("x.to.change.it.phone")) + "</div></div>";
                }
                var v = ee("/settings", r("permissions.title")) + '<p class="lead">' + r("x.each.one.is.here") + "</p>";
                v += '<div class="sgroup"><h2>' + r("x.what.the.app.may") + "</h2>" + c(r("x.notifications"), r("x.reminders.and.their.times"), l(i)) + ("granted" !== i ? u("permAskNotif", r("x.ask.now")) : "") + ("denied" === i ? p() : "") + c(r("x.location"), r("x.only.for.the.weather"), l(s)) + ("granted" !== s ? u("permAskGeo", r("x.allow.location")) : "") + ("denied" === s ? p() : "") + "</div>", v += '<div class="sgroup"><h2>' + r("x.steps.from.the.phone") + "</h2>" + c(r("x.activity.recognition"), r(e ? "x.with.this.allowed.today" : "x.this.one.needs.the"), l(o)) + (e && "granted" !== o ? u("permAskSteps", r("x.ask.now")) : "") + (e && "denied" === o ? p() : "") + "</div>", v += '<div class="sgroup"><h2>' + r("x.contacts") + "</h2>" + c(r("x.phone.contacts"), r("x.not.required.the.contacts"), '<span class="chip mute">' + r("x.not.required") + "</span>") + "</div>", v += '<div class="sgroup"><h2>' + r("x.never.asked.for") + "</h2>" + c(r("x.camera"), r("x.nothing.in.the.app"), '<span class="chip mute">' + r("x.not.needed") + "</span>") + c(r("x.microphone"), r("x.nothing.in.the.app2"), '<span class="chip mute">' + r("x.not.needed") + "</span>") + c(r("x.files.and.storage"), r("x.you.pick.a.file"), '<span class="chip mute">' + r("x.not.needed") + "</span>") + c(r("x.sms.and.call.logs"), r("x.the.app.never.reads"), '<span class="chip mute">' + r("x.not.needed") + "</span>") + "</div>";
                var m = String(d.settings && d.settings.permDenied || "");
                return m && (v += '<div class="sgroup"><h2>' + r("x.refused.on.this.device") + '</h2><div class="srow static"><span class="txt"><b>' + h(m.split(",").join(", ")) + "</b><span>" + h(r("x.these.were.refused.in")) + "</span></span></div>" + p() + "</div>"), v + '<div class="actions" style="margin-top:6px"><button class="btn ghost" id="permAgain">' + r("x.check.again") + "</button></div>";
            }() : "/settings/backup" === a ? ee("/settings", r("backup.title")) + '<p class="lead">' + r("x.one.backup.for.the") + '</p><div class="sgroup"><h2>' + r("x.make.a.backup") + '</h2><div class="srow static" style="display:block"><div class="field"><label for="bkPw">' + r("x.backup.password") + '</label><input class="input" id="bkPw" type="password" autocomplete="new-password" placeholder="' + h(r("x.at.least.8.characters")) + '"></div><div class="field"><label for="bkPw2">' + r("x.same.password.again") + '</label><input class="input" id="bkPw2" type="password" autocomplete="new-password"></div><div class="hint">' + r("x.this.password.is.only") + '</div><div class="err" id="bkErr"></div><div class="actions"><button class="btn" id="bkMake">' + r("x.create.backup.file") + '</button></div></div></div><div class="sgroup"><h2>' + r("x.restore.from.a.backup") + '</h2><div class="srow static" style="display:block"><div class="field"><label for="bkFile">' + r("x.backup.file") + '</label><input class="input" id="bkFile" type="file" accept=".json,application/json"></div><div class="field"><label for="bkPwR">' + r("x.password.of.that.backup") + '</label><input class="input" id="bkPwR" type="password" autocomplete="off"></div><div class="err" id="bkErrR"></div><div class="actions"><button class="btn" id="bkGo">' + r("x.open.this.backup") + '</button></div><div class="actions" id="bkConfirm" hidden><button class="btn danger" id="bkYes">' + r("x.yes.replace.this.device") + '</button></div><div class="hint">' + r("x.restoring.puts.the.backup") + "</div></div></div>" + Kt() : "/settings/privacy" === a ? ee("/settings", r("privacy.title")) + '<div class="sgroup"><h2>' + r("privacy.onDevice") + '</h2><div class="srow static"><span class="txt"><b>' + r("privacy.everything") + "</b><span>" + r("privacy.everythingSub") + '</span></span></div><div class="srow static"><span class="txt"><b>' + r("privacy.noAccount") + "</b><span>" + r("privacy.noAccountSub") + '</span></span></div></div><div class="sgroup"><h2>' + r("privacy.leaves") + '</h2><div class="srow static"><span class="txt"><b>' + r("privacy.weather") + "</b><span>" + r("privacy.weatherSub", {
                n: 11
            }) + '</span></span></div><div class="srow static"><span class="txt"><b>' + r("privacy.ai") + "</b><span>" + r("privacy.aiSub", {
                n: 8
            }) + '</span></span></div></div><div class="actions"><button class="btn ghost" data-go="/privacy">' + r("privacy.full") + "</button></div>" : "/settings/about" === a ? ee("/settings", r("appinfo.title")) + '<div class="sgroup"><h2>' + r("appinfo.build") + '</h2><div class="kv"><span class="k">' + r("appinfo.app") + '</span><span class="v">' + r("app.name") + ' Pro</span></div><div class="kv"><span class="k">' + r("appinfo.made") + '</span><span class="v">YugTools</span></div></div><div class="sgroup"><h2>' + r("appinfo.links") + '</h2><a class="srow" href="https://github.com/itsdolihemant/YugLifeOS-Pro" target="_blank" rel="noopener"><span class="txt"><b>' + r("appinfo.repo") + "</b><span>" + r("appinfo.repoSub") + '</span></span><span class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></span></a><a class="srow" href="https://github.com/itsdolihemant/YugLifeOS-Pro/blob/main/docs/spec.md" target="_blank" rel="noopener"><span class="txt"><b>' + r("appinfo.spec") + "</b><span>" + r("appinfo.specSub") + '</span></span><span class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></span></a><a class="srow" href="https://github.com/itsdolihemant/YugLifeOS-Pro/blob/main/docs/architecture.md" target="_blank" rel="noopener"><span class="txt"><b>' + r("appinfo.arch") + "</b><span>" + r("appinfo.archSub") + '</span></span><span class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></span></a></div><div class="sgroup"><h2>' + r("appinfo.legal") + '</h2><div class="srow static"><span class="txt"><b>' + r("appinfo.legalTitle") + "</b><span>" + r("appinfo.legalSub") + '</span></span></div></div><p class="foot">' + r("app.madeBy") + "</p>" : "/about" === a ? $t("about") : "/privacy" === a ? $t("privacy") : "/contact" === a ? $t("contact") : te(r("notfound.title"), r("notfound.lead")) + '<div class="actions"><button class="btn" data-go="/home">' + r("notfound.goHome") + "</button></div>" : x = '<div class="tool-full"><iframe class="tool-full-frame" id="calendarFrame" src="calendar/index.html" title="' + h(r("util.calendar")) + '"></iframe><button class="tool-full-back" type="button" data-go="/utilities" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">' + h(r("util.title")) + "</span></button></div>" : x = '<div class="tool-full"><iframe class="tool-full-frame" id="contactsFrame" src="contacts/index.html" title="' + h(r("util.contacts")) + '"></iframe><button class="tool-full-back" type="button" data-go="/utilities" aria-label="' + h(r("common.back")) + '"><span class="tool-full-back-arrow" aria-hidden="true">←</span><span class="tool-full-back-label">' + h(r("util.title")) + "</span></button></div>", 
            u("#app").innerHTML = x, window.scrollTo(0, 0), function() {
                var t = document.querySelector(".tool-full");
                if (!t) return;
                var e = t.querySelector(".tool-full-back"), a = t.querySelector("iframe");
                if (!e || !a) return;
                function n(t, e, a, n, i, s) {
                    for (var o = a, r = e, l = a + n, c = e + i, d = t.querySelectorAll('a,button,input,select,textarea,[role="button"],[onclick],[contenteditable="true"]'), u = 0; u < d.length; u++) {
                        var p = d[u].getBoundingClientRect();
                        if (p.width > 0 && p.height > 0 && p.left < l && p.right > o && p.top < c && p.bottom > r) return !0;
                    }
                    if (!1 === s) return !1;
                    for (var h = [ o + 3, o + n / 2, l - 3 ], v = [ r + 3, r + i / 2, c - 3 ], m = 0; m < h.length; m++) for (var g = 0; g < v.length; g++) {
                        var f = null;
                        try {
                            f = t.caretRangeFromPoint ? t.caretRangeFromPoint(h[m], v[g]) : null;
                        } catch (t) {
                            f = null;
                        }
                        if (f && f.startContainer) {
                            var b = f.startContainer, y = 3 === b.nodeType ? b.parentElement : b;
                            if (y && y.getBoundingClientRect && String(b.textContent || "").replace(/\s+/g, "")) {
                                var k = y.getBoundingClientRect();
                                if (h[m] >= k.left && h[m] <= k.right && v[g] >= k.top && v[g] <= k.bottom) return !0;
                            }
                        }
                    }
                    return !1;
                }
                function i(t, e, a) {
                    for (var n = t.elementFromPoint(e, a); n && 1 === n.nodeType; ) {
                        var i = (getComputedStyle(n).backgroundColor || "").match(/rgba?\(([^)]+)\)/);
                        if (i) {
                            var s = i[1].split(",");
                            if ((s.length > 3 ? parseFloat(s[3]) : 1) > .45) return .299 * parseFloat(s[0]) + .587 * parseFloat(s[1]) + .114 * parseFloat(s[2]);
                        }
                        n = n.parentElement;
                    }
                    return 255;
                }
                function s() {
                    if (e.isConnected) {
                        var s = null;
                        try {
                            s = a.contentDocument;
                        } catch (t) {
                            s = null;
                        }
                        if (s && s.body && s.elementFromPoint) {
                            var o = e.offsetWidth || 92, r = e.offsetHeight || 24, l = s.documentElement.clientWidth || 360, c = Math.max(8, l - 10 - o), d = null;
                            if (w(8, !0) && (d = 8), null === d) {
                                for (var u = 0, p = s.querySelectorAll('a,button,input,select,textarea,[role="button"],[onclick],[contenteditable="true"]'), h = 0; h < p.length; h++) {
                                    var v = p[h].getBoundingClientRect();
                                    v.width > 0 && v.height > 0 && v.height < 90 && v.bottom < 200 && v.left < c + o && v.right > c && v.top < 72 && (u = Math.max(u, v.bottom));
                                }
                                if (u > 0) {
                                    var m = Math.round(u) + 6;
                                    (w(m, !0) || w(m, !1)) && (d = m);
                                }
                            }
                            if (null === d) for (var g = 8; g <= 280; g += 4) if (w(g, !0)) {
                                d = g;
                                break;
                            }
                            if (null === d) for (var f = 8; f <= 280; f += 4) if (w(f, !1)) {
                                d = f;
                                break;
                            }
                            (null === d || d > 240) && (d = 8), e.style.right = "auto", e.style.left = c + "px", e.style.top = d + "px";
                            var b = {
                                x: c,
                                y: d
                            };
                            if ("yugmindFrame" === a.id) {
                                var y = s.querySelector("a.bk");
                                y && "none" !== y.style.display && (y.style.display = "none");
                            }
                            var k = i(s, b.x + o / 2, b.y + r / 2);
                            t.setAttribute("data-chip", k < 130 ? "onDark" : "onLight");
                        }
                    }
                    function w(t, e) {
                        return !n(s, t, c, o, r, e);
                    }
                }
                t.__paint = s, window.__chipResize || (window.__chipResize = !0, window.addEventListener("resize", function() {
                    var t = document.querySelector(".tool-full");
                    t && t.__paint && setTimeout(t.__paint, 140);
                }));
                var o = null;
                function r() {
                    var t = null;
                    try {
                        t = a.contentDocument;
                    } catch (e) {
                        t = null;
                    }
                    if (t && t.documentElement && !o) try {
                        (o = new MutationObserver(function() {
                            s();
                        })).observe(t.documentElement, {
                            attributes: !0,
                            attributeFilter: [ "class", "data-theme", "style" ],
                            childList: !0,
                            subtree: !1
                        }), t.body && o.observe(t.body, {
                            attributes: !0,
                            attributeFilter: [ "class", "style" ],
                            childList: !0,
                            subtree: !1
                        });
                    } catch (t) {
                        o = null;
                    }
                }
                a.addEventListener("load", function() {
                    setTimeout(r, 60), [ 90, 400, 900, 1600 ].forEach(function(t) {
                        setTimeout(s, t);
                    });
                }), setTimeout(r, 90), [ 160, 500, 1e3, 1800, 2800 ].forEach(function(t) {
                    setTimeout(s, t);
                });
            }(), ye(), function(a) {
                if ("/hub" === a || "/tool/hub" === a) return void function() {
                    for (var t = document.querySelectorAll("[data-hub]"), e = 0; e < t.length; e++) t[e].onclick = function(t) {
                        t && t.preventDefault();
                        var e = Et(this.getAttribute("data-hub"));
                        e && (Ot(e.id), w(e.route || "/hub/open/" + e.id));
                    };
                    for (var a = document.querySelectorAll("[data-fav]"), n = 0; n < a.length; n++) a[n].onclick = function(t) {
                        t && (t.preventDefault(), t.stopPropagation()), Ft(this.getAttribute("data-fav")), ge();
                    };
                    var i = u("#hubQ");
                    i && (i.oninput = function() {
                        for (var t = String(i.value || "").trim().toLowerCase(), e = document.querySelectorAll(".hrow"), a = 0, n = 0; n < e.length; n++) {
                            var s = e[n].querySelector("[data-hub]"), o = s ? String(s.getAttribute("data-name") || "") : "", r = !t || o.indexOf(t) >= 0;
                            e[n].style.display = r ? "" : "none", r && a++;
                        }
                        for (var l = document.querySelectorAll(".hubgroup"), c = 0; c < l.length; c++) {
                            for (var d = l[c].querySelectorAll(".hrow"), p = !1, h = 0; h < d.length; h++) if ("none" !== d[h].style.display) {
                                p = !0;
                                break;
                            }
                            l[c].style.display = p ? "" : "none";
                        }
                        var v = u("#hubNone");
                        v && (v.hidden = a > 0);
                    });
                }();
                if ("/tasks" === a || "/tasks/new" === a || 0 === a.indexOf("/tasks/edit/")) return void Mt(a);
                if ("/settings/backup" === a) return void Zt();
                if ("/settings/dashboard" === a) return void function() {
                    for (var e = document.querySelectorAll("[data-dcard]"), a = 0; a < e.length; a++) e[a].onclick = async function() {
                        var e = this.getAttribute("data-dcard"), a = Vt().slice(), n = a.indexOf(e);
                        n >= 0 ? a.splice(n, 1) : a.push(e);
                        try {
                            d.settings = await t.settings.save(Object.assign({}, d.settings, {
                                dashHidden: a
                            }));
                        } catch (t) {}
                        ge(), zt("weather") && !G.data && U(!0).then(function() { "/home" === k() && ge(); });
                    };
                    var n = u("#dashAll");
                    n && (n.onclick = async function() {
                        try {
                            d.settings = await t.settings.save(Object.assign({}, d.settings, {
                                dashHidden: []
                            }));
                        } catch (t) {}
                        ge();
                    });
                }();
                if (0 === a.indexOf("/hub/open/")) return;
                if (ne(a)) return;
                if (de(a)) return;
                if (pe(a)) return;
                if (ue(a)) return;
                if ("/tool/worktime" === a || 0 === a.indexOf("/worktime")) return;
                if ("/tool/yugmind" === a || 0 === a.indexOf("/yugmind")) return;
                if ("/tool/yugpdf" === a || 0 === a.indexOf("/yugpdf")) return;
                if ("/home" === a || "/" === a) return void function() {
                    Array.prototype.forEach.call(document.querySelectorAll("[data-eye]"), function(b) {
                        b.onclick = function() {
                            var t = b.getAttribute("data-eye");
                            return PRIV.reveal ? (PRIV.reveal = !1, void ge()) : PRIV.unlocked ? (PRIV.reveal = !0, void ge()) : void unlockReveal(function() {
                                PRIV.reveal = !0, ge();
                            });
                        };
                    });
                    var rf = document.getElementById("wRefresh");
                    rf && (rf.onclick = function() {
                        if (G.loading) return;
                        rf.disabled = !0, rf.classList.add("isload"), U(!0).then(function() {
                            ge();
                        });
                    }), (n = document.getElementById("wRetry")) && (n.onclick = function() {
                    G.ready = !1;
                    try {
                        localStorage.removeItem(R);
                    } catch (t) {}
                    U(!0).then(function() {
                        ge();
                    });
                    });
                }();
                var n;
                if (he(a) && o) return void o.wire(a);
                if (ve(a) && i) return void i.wire(a);
                if (me(a)) return;
                if ("/settings/general" === a) {
                    var s = u("#gSave");
                    s && (s.onclick = async function() {
                        var e = null;
                        try {
                            e = await t.settings.load();
                        } catch (t) {
                            e = null;
                        }
                        var a = Object.assign({}, e || d.settings);
                        a.name = u("#gName").value.trim().slice(0, 40);
                        var n = u("#gBday");
                        n && (a.birthday = String(n.value || "").slice(0, 10)), a.currency = u("#gCur").value, a.lang = u("#gLang").value, a.autolockMin = Number(u("#gLock").value) || 0;
                        var bio = u("#gBio");
                        bio && (a.bioLock = !!bio.checked);
                        var i = u("#gDateFmt"), s = u("#gTimeFmt");
                        i && (a.dateFmt = i.value), s && (a.timeFmt = s.value);
                        var o = u("#gLand");
                        o && (a.landing = o.value), d.settings = await t.settings.save(a), y(d.settings.lang), f(d.settings.theme), ge(), m(r("general.savedToast"));
                    });
                    photoWire();
                    var c = u("#gLang");
                    c && (c.onchange = async function() {
                        var a = c.value;
                        if (e.isReady(a)) {
                            y(a);
                            try {
                                d.settings = await t.settings.save(Object.assign({}, d.settings, {
                                    lang: a
                                }));
                            } catch (t) {
                                m(r("err.storage"));
                            }
                            ge();
                        } else ge();
                    });
                }
                if ("/settings/yugmind" === a) {
                    var p = u("#aiSave");
                    p && (p.onclick = function() {
                        var t = String(u("#aiKey").value || "").trim(), e = u("#aiErr");
                        t.length < 10 || /\s/.test(t) ? e && (e.textContent = r("x.that.does.not.look")) : !function(t) {
                            try {
                                return localStorage.setItem(jt, t), !0;
                            } catch (t) {
                                return !1;
                            }
                        }(t) ? e && (e.textContent = r("x.this.browser.did.not")) : (m(r("x.key.saved.on.this")), ge());
                    });
                    var v = u("#aiDel");
                    v && (v.onclick = function() {
                        !function() {
                            try {
                                return localStorage.removeItem(jt), !0;
                            } catch (t) {
                                return !1;
                            }
                        }(), m(r("x.key.removed")), ge();
                    });
                }
                if ("/settings/security" === a) {
                    var sb = u("#secBioRow");
                    sb && (sb.onclick = async function() {
                        if (!bioReady()) return;
                        var cur = null;
                        try { cur = await t.settings.load(); } catch (e) { cur = null; }
                        var next = Object.assign({}, cur || d.settings || {});
                        next.bioLock = !(next.bioLock !== !1);
                        d.settings = await t.settings.save(next);
                        var tr = u("#secBioTrack"), kn = u("#secBioKnob");
                        var isOn = !1 !== d.settings.bioLock;
                        if (tr) tr.style.background = isOn ? "#2563EB" : "#CBD5E1";
                        if (kn) kn.style.left = isOn ? "25px" : "3px";
                    });
                }
                if ("/settings/security" === a) {
                    t.lock.questionOf().then(function(t) {
                        var e = u("#qNow");
                        e && (e.textContent = t ? l()[t.index] || l()[0] : r("security.noQuestion"));
                    });
                    var g = u("#cGo");
                    g && (g.onclick = async function() {
                        var a = u("#cOld").value, n = u("#cNew").value, i = u("#cNew2").value;
                        if (t.util.validPin(n)) if (n === i) try {
                            await t.lock.changePin(a, n), u("#cErr").textContent = "", u("#cOld").value = "", u("#cNew").value = "", u("#cNew2").value = "", m(r("security.changed"));
                        } catch (t) {
                            u("#cErr").textContent = e.errorText(t);
                        } else u("#cErr").textContent = r("security.mismatch"); else u("#cErr").textContent = r("security.pinRule");
                    });
                    var b = u("#rNew");
                    b && (b.onclick = async function() {
                        try {
                            var a = await t.lock.regenerateRecovery();
                            u("#rBox").innerHTML = '<div class="codebox">' + h(a) + '</div><div class="actions" style="margin:0 0 6px"><button class="btn ghost small" id="rcCopy">' + r("common.copy") + '</button></div><div class="hint">' + r("security.recoveryOnce") + "</div>", u("#rcCopy").onclick = function() {
                                navigator.clipboard.writeText(a).then(function() {
                                    m(r("common.copied"));
                                }, function() {
                                    m(r("common.copyFailed"));
                                });
                            };
                        } catch (t) {
                            u("#rErr").textContent = e.errorText(t);
                        }
                    });
                    var k = u("#qGo");
                    k && (k.onclick = async function() {
                        var a = u("#qAns").value;
                        if (t.util.normAnswer(a)) try {
                            await t.lock.setQuestion(Number(u("#qSel").value) || 0, a), m(r("security.questionSaved")), ge();
                        } catch (t) {
                            u("#qErr").textContent = e.errorText(t);
                        } else u("#qErr").textContent = r("security.answerEmpty");
                    });
                }
                if ("/settings/permissions" === a) {
                    var x = window.YLP_NATIVE, S = !(!x || !x.isNative()), A = u("#permAskNotif");
                    A && (A.onclick = async function() {
                        if (S) {
                            try {
                                x.askPermissions([ x.CAP.NOTIFY ]);
                            } catch (t) {}
                            ge();
                        } else {
                            try {
                                m(r("lock.notifGranted", {
                                    s: await Notification.requestPermission()
                                }));
                            } catch (t) {
                                m(r("lock.browserRefused"));
                            }
                            ge();
                        }
                    });
                    var M = u("#permAskGeo");
                    M && (M.onclick = async function() {
                        if (S) {
                            try {
                                x.askPermissions([ x.CAP.LOCATION ]);
                            } catch (t) {}
                            ge();
                        } else {
                            M.disabled = !0, M.textContent = r("x.asking");
                            try {
                                await new Promise(function(t, e) {
                                    navigator.geolocation.getCurrentPosition(t, e, {
                                        enableHighAccuracy: !0,
                                        timeout: 12e3,
                                        maximumAge: 0
                                    });
                                }), m(r("x.location.allowed"));
                            } catch (t) {
                                m(r("x.location.was.not.allowed"));
                            }
                            ge();
                        }
                    });
                    var P = u("#permAskSteps");
                    P && (P.onclick = function() {
                        try {
                            x.askPermissions([ x.CAP.STEPS ]);
                        } catch (t) {}
                        ge();
                    });
                    var C = u("#permAgain");
                    C && (C.onclick = function() {
                        ge();
                    });
                }
            }(a), function(t) {
                var e = function(t) {
                    return 0 === t.indexOf("/tools") || 0 === t.indexOf("/tool/") || 0 === t.indexOf("/hub") ? "tools" : 0 === t.indexOf("/insights") ? "insights" : 0 === t.indexOf("/more") || 0 === t.indexOf("/settings") ? "more" : "home";
                }(t);
                p(".nav button[data-tab]").forEach(function(t) {
                    t.getAttribute("data-tab") === e ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current");
                });
            }(a), be(!1), fe();
        }
    }
    function fe() {
        var t = u("#menuBtn");
        t && t.setAttribute("aria-label", r("nav.menu"));
        var e = u("#drawerClose");
        e && e.setAttribute("aria-label", r("nav.close"));
        var a = document.querySelector(".nav");
        a && a.setAttribute("aria-label", r("nav.main")), p(".nav button[data-tab]").forEach(function(t) {
            var e = t.getAttribute("data-tab"), a = t.querySelector("span");
            a && (a.textContent = r("nav." + e));
        });
        var n = u("#previewChip");
        n && (n.textContent = r("app.preview"));
        var i = u("#brandSub");
        i && (i.textContent = r("x.your.entire.life.one"));
        var s = p("#drawer nav a[data-go]"), o = {
            "/about": "more.about",
            "/privacy": "more.privacy",
            "/contact": "more.contact",
            "/settings": "more.settings",
            "/settings/permissions": "more.permissions",
            "/settings/backup": "more.backup"
        };
        s.forEach(function(t) {
            var e = o[t.getAttribute("data-go")];
            e && (t.textContent = r(e));
        });
        var l = u("#drawerLockNow");
        l && (l.textContent = r("more.lockNow"));
        var c = u("#drawerBuild");
        c && (c.style.display = "none");
        var d = u("#footMade");
        d && (d.textContent = E("extra.made", "Made by YugTools - YugLife OS Pro"));
        var h = u("#drawerSub");
        h && (h.textContent = r("app.pro"));
        var v = u("#centreBtn");
        v && v.setAttribute("aria-label", r("nav.yugmindOpen"));
        var m = u("#drawer");
        m && m.setAttribute("aria-label", r("nav.main"));
        var g = u("#buildStamp");
        g && (g.style.display = "none"), f(document.documentElement.getAttribute("data-theme") || "light");
    }
    function be(t) {
        var e = u("#drawer"), a = u("#scrim"), n = u("#menuBtn");
        e && a && (e.classList.toggle("on", t), a.classList.toggle("on", t), n && n.setAttribute("aria-expanded", t ? "true" : "false"));
    }
    function ye() {
        var t = new Date, a = u("#clock"), n = u("#date");
        a && (a.textContent = function(t, e) {
            var a = t.getHours(), n = t.getMinutes();
            if ("12h" === String(e && e.timeFmt || "24h")) {
                var i = a >= 12 ? "PM" : "AM", s = a % 12;
                return s || (s = 12), s + ":" + v(n) + " " + i;
            }
            return v(a) + ":" + v(n);
        }(t, d.settings)), n && (n.textContent = function(t, a) {
            var n = e.get(), i = "hi" === n, s = "bn" === n, o = "mr" === n, l = o ? [ "जाने", "फेब्रु", "मार्च", "एप्रि", "मे", "जून", "जुलै", "ऑग", "सप्टें", "ऑक्टो", "नोव्हें", "डिसें" ] : s ? [ "জানু", "ফেব্রু", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে" ] : i ? [ "जन", "फ़र", "मार्च", "अप्रै", "मई", "जून", "जुल", "अग", "सित", "अक्टू", "नव", "दिस" ] : [ "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" ], c = o ? [ "रवि", "सोम", "मंगळ", "बुध", "गुरु", "शुक्र", "शनि" ] : s ? [ "রবি", "সোম", "মঙ্গল", "বুধ", "বৃহস্পতি", "শুক্র", "শনি" ] : i ? [ "रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि" ] : [ "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" ], d = t.getDate(), u = e.dict[n] && e.dict[n]["extra.wd.0"] ? r("x.mon." + t.getMonth()) : l[t.getMonth()], p = t.getFullYear(), h = String(a && a.dateFmt || "dmy"), v = "mdy" === h ? u + " " + d + ", " + p : "ymd" === h ? p + " " + u + " " + d : d + " " + u + " " + p;
            return E("extra.wd." + t.getDay(), c[t.getDay()]) + ", " + v;
        }(t, d.settings));
        var i = u("#calDay");
        i && (i.textContent = String(t.getDate()));
    }
    async function ke() {
        await le(), document.title = r("app.name") + " Pro";
        try {
            y(localStorage.getItem("ylp_lang") || "en");
        } catch (t) {
            y("en");
        }
        try {
            f(localStorage.getItem("ylp_theme") || "light");
        } catch (t) {
            f("light");
        }
        window.addEventListener("message", function(e) {
            var a = e.data || {};
            if (a && "vault-need-key" === a.yg) {
                var vf = u("#vaultFrame");
                if (!vf || !vf.contentWindow || e.source !== vf.contentWindow) return;
                if (document.querySelector(".pinov")) return;
                return void unlockForSensitive(vaultHandKey);
            }
            if (a && a.yg && e.source) {
                var yf = u("#yugmindFrame");
                if (yf && yf.contentWindow && e.source === yf.contentWindow) {
                    var yReply = function (m) { m.reqId = a.reqId; try { e.source.postMessage(m, "*"); } catch (x) {} };
                    try {
                        if ("yg-store-all" === a.yg) {
                            t.store.all(a.store).then(function (recs) { yReply({ yg: "yg-store-all-ok", recs: recs || [] }); })
                                .catch(function (err) { yReply({ yg: "yg-locked", why: String(err && err.message || err) }); });
                            return;
                        }
                        if ("yg-store-put" === a.yg) {
                            t.store.put(a.store, a.id, a.type, a.payload).then(function () { yReply({ yg: "yg-store-put-ok", id: a.id }); })
                                .catch(function (err) { yReply({ yg: "yg-locked", why: String(err && err.message || err) }); });
                            return;
                        }
                        if ("yg-store-get" === a.yg) {
                            t.store.get(a.store, a.id).then(function (rec) { yReply({ yg: "yg-store-get-ok", rec: rec || null }); })
                                .catch(function (err) { yReply({ yg: "yg-locked", why: String(err && err.message || err) }); });
                            return;
                        }
                        if ("yg-store-del" === a.yg) {
                            t.store.remove(a.store, a.id).then(function () { yReply({ yg: "yg-store-del-ok" }); })
                                .catch(function () { yReply({ yg: "yg-store-del-err" }); });
                            return;
                        }
                        if ("yg-vault-queue" === a.yg) {
                            var yq = [];
                            try { yq = JSON.parse(localStorage.getItem("ylp_vault_pending") || "[]"); } catch (yqe) { yq = []; }
                            if (!Array.isArray(yq)) yq = [];
                            yq.push(a.item);
                            localStorage.setItem("ylp_vault_pending", JSON.stringify(yq));
                            yReply({ yg: "yg-vault-queued" });
                            return;
                        }
                        if ("yg-vault-unqueue" === a.yg) {
                            var yq2 = [];
                            try { yq2 = JSON.parse(localStorage.getItem("ylp_vault_pending") || "[]"); } catch (yqe2) { yq2 = []; }
                            if (Array.isArray(yq2)) {
                                yq2 = yq2.filter(function (x) { return !x || x.at !== a.id; });
                                localStorage.setItem("ylp_vault_pending", JSON.stringify(yq2));
                            }
                            yReply({ yg: "yg-vault-unqueued" });
                            return;
                        }
                    } catch (yErr) { yReply({ yg: "yg-err", why: String(yErr && yErr.message || yErr) }); return; }
                }
            }
            "ylp-finance-theme" !== a.type || "dark" !== a.theme && "light" !== a.theme || (f(a.theme), d.settings && t.settings.save(Object.assign({}, d.settings, {
                theme: a.theme
            })).then(function(t) {
                d.settings = t;
            }).catch(function() {}));
        }), document.addEventListener("click", function(e) {
            var a = e.target.closest ? e.target.closest("[data-go]") : null;
            if (a) return e.preventDefault(), void w(a.getAttribute("data-go"));
            var n = e.target.closest ? e.target.closest("[data-act]") : null;
            if (n) {
                var i = n.getAttribute("data-act");
                "locknow" === i && (vaultLockFrames(), vaultLockFrames(), t.lock.lockNow(), S("unlock")), "erase" === i && (S("forgot"), L());
            }
        });
        var e = u("#lock");
        e && e.addEventListener("change", function(t) {
            t.target && "lockLang" === t.target.id && (d.langPicked = t.target.value, y(t.target.value), P());
        }), u("#menuBtn").onclick = function() {
            be(!0);
        }, u("#scrim").onclick = function() {
            be(!1);
        }, u("#drawerClose").onclick = function() {
            be(!1);
        };
        var a = u("#bellBtn");
        a && (a.onclick = function() {
            m(r("x.no.new.alerts"));
        });
        var n = u("#themeBtn");
        n && (n.onclick = b), document.addEventListener("keydown", function(t) {
            "Escape" === t.key && be(!1);
        }), p(".nav button[data-tab]").forEach(function(t) {
            t.onclick = function() {
                var e = t.getAttribute("data-tab");
                "home" === e ? w("/home") : "tools" === e ? w("/tools") : "insights" === e ? w("/insights") : "more" === e && w("/more");
            };
        });
        var i = u("#centreBtn");
        if (i && (i.onclick = function() {
            w("/tool/yugmind");
        }), window.ylpPrevRoute = k(), window.addEventListener("hashchange", function() {
            var ylpNow = k(), ylpWas = window.ylpPrevRoute;
            window.ylpPrevRoute = ylpNow;
            if ("/tools" === ylpNow && ylpWas && !/^\/(home|tools|insights|more)$/.test(ylpWas)) {
                try { history.replaceState(null, "", "#/home"); } catch (ylpErr) {}
                window.ylpPrevRoute = "/home";
                return ge();
            }
            ge();
        }), document.addEventListener("visibilitychange", function() {
            if ("hidden" !== document.visibilityState) {
                var e = Number(d.settings && d.settings.autolockMin);
                d.hiddenAt && e > 0 && t.lock.isUnlocked() && Date.now() - d.hiddenAt > 6e4 * e && (vaultLockFrames(), t.lock.lockNow(), S("unlock")), d.hiddenAt = 0;
            } else d.hiddenAt = Date.now();
        }), setInterval(function() {
            if (t.lock.isUnlocked()) {
                ye();
                try {
                    o && o.tick && o.tick();
                } catch (t) {}
                try {
                    !function() {
                        if (t.lock.isUnlocked()) {
                            var e = $("yuglife_calendar");
                            if (Array.isArray(e) && e.length) for (var a = new Date, n = v(a.getHours()) + ":" + v(a.getMinutes()), i = tt(), s = 0; s < e.length; s++) {
                                var o = e[s];
                                if (o && et(o.date) === i) {
                                    var r = String(o.time || "");
                                    if (r && r.slice(0, 5) === n) {
                                        var l = String(o.id || o.date + "|" + r + "|" + (o.text || o.title || ""));
                                        if (!Ht[l]) {
                                            Ht[l] = !0;
                                            var c = String(o.text || o.title || "").trim() || r("x.calendar.event"), d = o.out ? r("x.time.to.leave.for") : r("x.it.is.time");
                                            try {
                                                window.Notification && "granted" === Notification.permission ? new Notification(c, {
                                                    body: d
                                                }) : m(c + " · " + d);
                                            } catch (t) {
                                                try {
                                                    m(c + " · " + d);
                                                } catch (t) {}
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }();
                } catch (t) {}
            }
        }, 2e4), "serviceWorker" in navigator) try {
            navigator.serviceWorker.register("sw.js", {
                updateViaCache: "none"
            });
        } catch (t) {}
        var s = !0;
        try {
            await Promise.race([ t.store.ready(), new Promise(function(t, e) {
                setTimeout(function() {
                    e(new Error("storage-timeout"));
                }, 8e3);
            }) ]);
        } catch (t) {
            s = !1;
            try {
                m(r("err.storage"));
            } catch (t) {}
        }
        if (s) {
            var l = !1;
            try {
                l = await t.lock.hasLock();
            } catch (t) {
                l = !1;
            }
            l ? (d.lockedView = "unlock", S("unlock")) : (d.lockedView = "setup", S("setup"));
        } else !function() {
            var t = x();
            if (t) {
                t.classList.add("on"), document.body.style.overflow = "hidden", t.innerHTML = '<div class="lock-card">' + M() + '<div class="step">' + r("security.danger") + "</div><h2>" + r("err.storageTitle") + '</h2><p class="sub">' + r("err.storageBody") + '</p><div class="actions"><button class="btn" id="stReload">' + r("err.reload") + "</button></div></div>";
                var e = u("#stReload");
                e && (e.onclick = function() {
                    location.reload();
                });
            }
        }();
    }
    n && n.init && n.init({
        esc: h,
        money: g,
        t: r,
        toast: m,
        go: w,
        head: te,
        backHead: ee,
        srow: ae,
        empty: lt,
        rerender: function() {
            ge();
        }
    }), o && o.init && o.init({
        esc: h,
        money: g,
        t: r,
        toast: m,
        go: w,
        head: te,
        backHead: ee,
        srow: ae,
        empty: lt,
        rerender: function() {
            ge();
        }
    }), i && i.init && i.init({
        esc: h,
        money: g,
        t: r,
        toast: m,
        go: w,
        head: te,
        backHead: ee,
        srow: ae,
        empty: lt,
        rerender: function() {
            ge();
        }
    }), s && s.init && s.init({
        esc: h,
        money: g,
        t: r,
        toast: m,
        go: w,
        head: te,
        backHead: ee,
        srow: ae,
        empty: lt,
        rerender: function() {
            ge();
        }
    }), "loading" === document.readyState ? document.addEventListener("DOMContentLoaded", ke) : ke(), window.YugApp = {
        build: "2026-12-16.129",
        version: "0.1.0",
        go: w,
        render: ge,
        t: r
    };
}();