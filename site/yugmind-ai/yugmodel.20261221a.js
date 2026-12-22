/* YugMind local model manager + router. 20261221a
   Downloads a GGUF model into this device's browser storage, with resume,
   progress, one active model, and a delete button.
   Router: decides per question whether it goes to the cloud AI or the local model.
   Money figures never come from either model; the rule layer answers those. */
(function () {
  "use strict";
  var KEY_ACTIVE = "ylp_llm_active";
  var KEY_PART = "ylp_llm_partial_";
  var DIR = "yugmodels";

  var MODELS = [
    { id: "qwen3-0.6b", name: "Qwen3 0.6B", bytes: 396705472, note: "smallest",
      url: "https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf", file: "Qwen3-0.6B-Q4_K_M.gguf" },
    { id: "gemma3-1b", name: "Gemma 3 1B", bytes: 806058272, note: "light",
      url: "https://huggingface.co/unsloth/gemma-3-1b-it-GGUF/resolve/main/gemma-3-1b-it-Q4_K_M.gguf", file: "gemma-3-1b-it-Q4_K_M.gguf" },
    { id: "qwen3-1.7b", name: "Qwen3 1.7B", bytes: 1107409472, note: "recommended",
      url: "https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf", file: "Qwen3-1.7B-Q4_K_M.gguf" },
    { id: "qwen3-4b", name: "Qwen3 4B", bytes: 2497281312, note: "heaviest",
      url: "https://huggingface.co/unsloth/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf", file: "Qwen3-4B-Q4_K_M.gguf" }
  ];

  function gb(b) { return (b / 1000000000).toFixed(b < 1000000000 ? 2 : 1) + " GB"; }

  function opfs() {
    if (!navigator.storage || !navigator.storage.getDirectory) return Promise.reject(new Error("no-opfs"));
    return navigator.storage.getDirectory().then(function (root) { return root.getDirectoryHandle(DIR, { create: true }); });
  }
  function modelHandle(name) { return opfs().then(function (d) { return d.getFileHandle(name, { create: false }); }); }

  function has(id) {
    var m = byId(id);
    if (!m) return Promise.resolve(false);
    return modelHandle(m.file).then(function () { return true; }).catch(function () { return false; });
  }

  function byId(id) { for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i]; return null; }

  function partialSize(m) {
    return opfs().then(function (d) {
      return d.getFileHandle(m.file + ".part", { create: false }).then(function (h) { return h.getFile(); })
        .then(function (f) { return f.size; }).catch(function () { return 0; });
    }).catch(function () { return 0; });
  }

  /* Download with resume: keeps a .part file, asks the server only for the rest. */
  function download(id, onProgress) {
    var m = byId(id);
    if (!m) return Promise.reject(new Error("unknown-model"));
    return opfs().then(function (d) {
      return partialSize(m).then(function (have) {
        var headers = have > 0 ? { Range: "bytes=" + have + "-" } : {};
        return fetch(m.url, { headers: headers }).then(function (res) {
          if (!res.ok && res.status !== 206) throw new Error("http " + res.status);
          var total = m.bytes;
          var cr = res.headers.get("content-range");
          if (cr) { var t = /\/(\d+)/.exec(cr); if (t) total = Number(t[1]); }
          var reader = res.body.getReader();
          var written = have;
          return d.getFileHandle(m.file + ".part", { create: true }).then(function (fh) {
            return fh.createWritable({ keepExistingData: have > 0 }).then(function (w) {
              if (have > 0) return w.seek(have).then(loop);
              return loop();
              function loop() {
                return reader.read().then(function (r) {
                  if (r.done) return w.close().then(finish);
                  return w.write(r.value).then(function () {
                    written += r.value.length;
                    if (onProgress) onProgress(written, total);
                    return loop();
                  });
                });
              }
              function finish() {
                return d.removeEntry(m.file).catch(function () {}).then(function () {
                  return d.getFileHandle(m.file + ".part").then(function (ph) {
                    return ph.getFile().then(function (f) {
                      return d.getFileHandle(m.file, { create: true }).then(function (nh) {
                        return nh.createWritable().then(function (nw) {
                          return nw.write(f).then(function () { return nw.close(); });
                        });
                      });
                    });
                  });
                }).then(function () {
                  return d.removeEntry(m.file + ".part").catch(function () {});
                }).then(function () {
                  setActive(id);   /* auto-activate on completion */
                  return { id: id, bytes: written };
                });
              }
            });
          });
        });
      });
    });
  }

  function remove(id) {
    var m = byId(id);
    if (!m) return Promise.resolve(false);
    return opfs().then(function (d) {
      return d.removeEntry(m.file).catch(function () {}).then(function () {
        return d.removeEntry(m.file + ".part").catch(function () {});
      }).then(function () {
        if (localStorage.getItem(KEY_ACTIVE) === id) localStorage.removeItem(KEY_ACTIVE);
        return true;
      });
    }).catch(function () { return false; });
  }

  function active() { var a = getActive(); return a && byId(a) ? a : ""; }

  /* ---------- router ---------- */
  var LIVE = /(aaj|today|abhi|right now|current|latest|news|weather|mausam|मौसम|तापमान|temperature|price|rate|bhav|भाव|कीमत|दाम|share|stock|nifty|sensex|score|match|election|result|gold rate|silver rate|petrol|diesel|dollar|rupee rate|kitna chal raha|kya chal raha)/i;
  var MINE = /(mera|meri|mere|my |apna|हिसाब|hisaab|kharcha|खर्च|expense|budget|salary|duty|attendance|shift|task|reminder|calendar|schedule|contact|ka number|ka phone|phone number|event|appointment|meeting|note|diary|resume|vault|finance|worktime|kitna kharch|kitna bacha|kitni duty|kitne paise|मेरा|मेरी|मेरे|कैलेंडर|संपर्क|नंबर)/i;
  var GENERAL = /(kya hai|what is|explain|samjhao|difference|kaise hota|history|itihas|science|formula|meaning|matlab)/i;

  /* returns { where: "local" | "cloud", why: "..." } */
  function isMine(q){ return MINE.test(String(q||"")); }

  function route(q, opts) {
    opts = opts || {};
    var text = String(q || "");
    var online = opts.online !== undefined ? opts.online : (navigator.onLine !== false);
    var hasModel = !!active();
    /* no internet: the phone answers, model or not, rather than failing */
    if (!online) return { where: "local", why: "no internet" };
    /* a Gemini key is saved: general questions go to Gemini, which is far quicker than the
       phone's own model. Only his own records stay on the phone. */
    if (MINE.test(text)) return { where: "local", why: "about his own records" };
    if (opts.hasCloud) return { where: "cloud", why: "key saved, cloud is quicker" };
    if (!hasModel) return { where: "cloud", why: "no model on the phone" };
    if (LIVE.test(text)) return { where: "cloud", why: "needs live information" };
    if (MINE.test(text)) return { where: "local", why: "about his own records" };
    if (GENERAL.test(text)) return { where: "cloud", why: "general knowledge" };
    if (text.length <= 40) return { where: "local", why: "short exchange" };
    return { where: "cloud", why: "longer question, cloud is stronger" };
  }

  /* ---------- inside the Android app: the model lives as a real file, run by llama.cpp ---------- */
  function nativeOn(){ try{ return !!(window.YugLLM && window.YugLLM.nativeAvailable()); }catch(e){ return false; } }
  var waiters = {};
  window.YugNativeProgress = function(id, done, total, state){
    var w = waiters[id]; if(!w) return;
    if(state === "downloading"){ if(w.onProgress) w.onProgress(done, total); return; }
    delete waiters[id];
    if(state === "done"){ setActive(id); w.resolve({ id: id, bytes: done }); }
    else w.reject(new Error(String(state||"download failed")));
  };
  function nativeDownload(id, onProgress){
    var m = byId(id); if(!m) return Promise.reject(new Error("unknown-model"));
    return new Promise(function(resolve, reject){
      waiters[id] = { resolve: resolve, reject: reject, onProgress: onProgress };
      try{ window.YugLLM.download(id, m.url, m.bytes); }
      catch(e){ delete waiters[id]; reject(e); }
    });
  }
  function cancelAny(id){
    if(!nativeOn()){ return Promise.resolve(false); }
    try{ if(window.YugLLM.cancel) window.YugLLM.cancel(); }catch(e){}
    var w = waiters[id];
    if(w){ delete waiters[id]; try{ w.reject(new Error("cancelled")); }catch(e){} }
    return Promise.resolve(true);
  }
  /* The fallback way in: a model file the phone already has. The phone's own picker opens,
     the copy runs natively and reports progress, and the row ends up the same as a download. */
  function importAny(id){
    var m = byId(id); if(!m) return Promise.reject(new Error("unknown-model"));
    if(!nativeOn()) return Promise.reject(new Error("no-native"));
    return new Promise(function(resolve, reject){
      waiters[id] = { resolve: resolve, reject: reject, onProgress: null };
      try{ window.YugLLM.pickModel(id); }
      catch(e){ delete waiters[id]; reject(e); }
    });
  }
  function openPage(id){
    var m = byId(id) || MODELS[0];
    try{
      if(window.YugNative && window.YugNative.call){ window.YugNative.call("openUrl", m.url); return true; }
      window.open(m.url, "_blank"); return true;
    }catch(e){ return false; }
  }
  /* How much the models on this phone really take, read from the files themselves. */
  function usedBytes(){
    if(nativeOn()){
      try{ return Promise.resolve(window.YugLLM.modelsBytes ? window.YugLLM.modelsBytes() : 0); }
      catch(e){ return Promise.resolve(0); }
    }
    return Promise.all(MODELS.map(function(m){ return has(m.id).then(function(ok){ return ok ? m.bytes : 0; }); }))
      .then(function(list){ return list.reduce(function(a,b){ return a+b; }, 0); });
  }
  function nativeHas(id){ try{ return Promise.resolve(!!window.YugLLM.hasModel(id)); }catch(e){ return Promise.resolve(false); } }
  function nativeRemove(id){ try{ var ok=window.YugLLM.deleteModel(id); clearActive(id); return Promise.resolve(!!ok); }catch(e){ return Promise.resolve(false); } }

  /* What the phone's model is told to do. It answers in the language it was asked in,
     in one or two sentences, which is what these small models can actually manage. */
  var SYSTEM = "You are Yug, a helpful assistant inside a phone app. Answer in the same language the user writes in. Keep the answer to one or two short sentences. Do not repeat the question.";

  /* Ask the phone's model. Empty string when the engine is not there or gave nothing usable. */
  function ask(prompt, maxTokens){
    if(!nativeOn()) return Promise.resolve("");
    try{
      if(!window.YugLLM.ready() && !window.YugLLM.load(active(), 2)) return Promise.resolve("");
      var out = window.YugLLM.generate(SYSTEM, String(prompt||""), maxTokens||96);
      return Promise.resolve(typeof out === "string" ? out.trim() : "");
    }catch(e){ return Promise.resolve(""); }
  }

  /* A test the emulator can trigger: open this page with #llmtest and it downloads the
     smallest model, waits for it to activate, and asks it one short Hindi question.
     The result goes to the page console, which the Android shell writes to logcat. */
  /* Some pages cannot touch browser storage (a file:// page can refuse it). Keep the
     chosen model in memory as well, so the Model screen still works when storage says no. */
  var MEM_ACTIVE = "";
  function getActive(){
    try { return localStorage.getItem(KEY_ACTIVE) || MEM_ACTIVE; } catch(e){ return MEM_ACTIVE; }
  }
  function setActive(id){
    MEM_ACTIVE = id;
    try { localStorage.setItem(KEY_ACTIVE, id); } catch(e){}
  }
  function clearActive(id){
    if (MEM_ACTIVE === id) MEM_ACTIVE = "";
    try { if (localStorage.getItem(KEY_ACTIVE) === id) localStorage.removeItem(KEY_ACTIVE); } catch(e){}
  }

  function selfTest(){
    setTimeout(async function(){
      var M = window.YugModel;
      try{
        console.log("LLMTEST:start native=" + nativeOn());
        var spec = M.byId("qwen3-0.6b");
        window.YugLLM.download("qwen3-0.6b", spec.url, spec.bytes);
        console.log("LLMTEST:download asked " + spec.bytes + " bytes");
        var tries = 0;
        while (!window.YugLLM.hasModel("qwen3-0.6b") && tries < 240) {
          await new Promise(function(r){ setTimeout(r, 2000); });
          tries++;
          if (tries % 15 === 0) console.log("LLMTEST:waiting bytes=" + window.YugLLM.modelBytes("qwen3-0.6b"));
        }
        console.log("LLMTEST:on device bytes=" + window.YugLLM.modelBytes("qwen3-0.6b"));
        var loaded = window.YugLLM.load("qwen3-0.6b", 2);
        console.log("LLMTEST:load " + loaded);
        /* two questions a person would actually ask, through the same call the chat uses */
        var qs = ["नमस्ते, तुम कौन हो?", "सुबह जल्दी उठने के लिए क्या करूँ?"];
        for (var qi = 0; qi < qs.length; qi++) {
          var out = await M.ask(qs[qi], 96);
          console.log("LLMTEST:result" + (qi + 1) + " " + JSON.stringify({ q: qs[qi], len:(out||"").length, text:(out||"").slice(0,240) }));
          if (qi === 0) console.log("LLMTEST:result " + JSON.stringify({ len:(out||"").length, text:(out||"").slice(0,240) }));
        }
        /* the recommended model, one question, so the difference is visible in the same report */
        try {
          var big = M.byId("qwen3-1.7b");
          if (!window.YugLLM.hasModel("qwen3-1.7b")) {
            window.YugLLM.download("qwen3-1.7b", big.url, big.bytes);
            console.log("LLMTEST:big download asked " + big.bytes);
            var t2 = 0;
            while (!window.YugLLM.hasModel("qwen3-1.7b") && t2 < 300) {
              await new Promise(function(r){ setTimeout(r, 2000); });
              t2++;
            }
          }
          console.log("LLMTEST:big on device bytes=" + window.YugLLM.modelBytes("qwen3-1.7b"));
          console.log("LLMTEST:big load " + window.YugLLM.load("qwen3-1.7b", 2));
          var o2 = await M.ask("नमस्ते, तुम कौन हो?", 96);
          console.log("LLMTEST:bigresult " + JSON.stringify({ len:(o2||"").length, text:(o2||"").slice(0,300) }));
        } catch (e) { console.log("LLMTEST:bigerror " + (e && e.message ? e.message : String(e))); }
        console.log("LLMTEST:done");
      }catch(e){ console.log("LLMTEST:error " + (e && e.message ? e.message : String(e))); }
    }, 2500);
  }
  if (typeof location !== "undefined" &&
      (String(location.hash).indexOf("llmtest") >= 0 || String(location.search).indexOf("llmtest") >= 0)) selfTest();


  /* ---------- one door for the sheet ----------
     Inside the app the model is a real file that the app itself downloads and keeps;
     in a browser it lives in this page's storage. The Model sheet only ever calls these,
     so it cannot end up asking the browser for something the app has to fetch. */
  function hasAny(id){ return nativeOn() ? nativeHas(id) : has(id); }
  function downloadAny(id, onProgress){ return nativeOn() ? nativeDownload(id, onProgress) : download(id, onProgress); }
  function removeAny(id){ return nativeOn() ? nativeRemove(id) : remove(id); }
  function partialAny(id){
    var m = byId(id); if(!m) return Promise.resolve(0);
    if(nativeOn()){
      try { return Promise.resolve(window.YugLLM.hasModel(id) ? m.bytes : 0); } catch(e){ return Promise.resolve(0); }
    }
    return partialSize(m);
  }

  window.YugModel = {
    nativeOn: nativeOn, ask: ask, cancel: cancelAny, importFile: importAny, openPage: openPage, usedBytes: usedBytes,
    MODELS: MODELS, gb: gb, has: hasAny, download: downloadAny, remove: removeAny,
    active: active, route: route, isMine: isMine, partialSize: partialAny, byId: byId,
    setActive: setActive
  };
})();
