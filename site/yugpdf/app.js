/* YugPDF — every PDF tool works on this device. Nothing is uploaded anywhere. */
(function () {
  'use strict';
  var BUILD = '2026-12-16.112';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var app = $('#app'), splash = $('#splash'), splashText = $('#splashText');
  var backBtn = $('#backBtn'), backLabel = $('#backLabel'), where = $('#where');
  var fileIn = $('#fileIn'), imgIn = $('#imgIn');

  try { pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js'; } catch (e) {}

  var S = { bytes: null, name: '', jdoc: null, ldoc: null, pages: 0, meta: null, pageSizes: [] };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function busy(msg) { splashText.textContent = msg || 'Working…'; splash.classList.add('on'); }
  function idle() { splash.classList.remove('on'); }
  function kb(n) { return n >= 1048576 ? (Math.round(n / 104857.6) / 10) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function note(html, kind) { return '<div class="' + (kind || 'hint') + '">' + html + '</div>'; }

  function download(bytes, filename, mime) {
    var blob = new Blob([bytes], { type: mime || 'application/pdf' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return filename;
  }
  function outName(suffix) {
    var base = (S.name || 'document.pdf').replace(/\.pdf$/i, '');
    return base + suffix + '.pdf';
  }
  function readBytes(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(new Uint8Array(fr.result)); };
      fr.onerror = function () { rej(new Error('That file could not be read.')); };
      fr.readAsArrayBuffer(file);
    });
  }
  function pickPdf(cb) {
    fileIn.value = '';
    fileIn.onchange = function () { if (fileIn.files && fileIn.files[0]) cb(fileIn.files[0]); };
    fileIn.click();
  }
  function pickImages(cb) {
    imgIn.value = '';
    imgIn.onchange = function () { if (imgIn.files && imgIn.files.length) cb(Array.prototype.slice.call(imgIn.files)); };
    imgIn.click();
  }

  /* ---------- loading a PDF ---------- */
  async function loadPdf(file, password) {
    busy('Reading ' + file.name + '…');
    try {
      var bytes = await readBytes(file);
      S.bytes = bytes; S.name = file.name; S.jdoc = null; S.ldoc = null; S.meta = null; S.pageSizes = [];
      var task = pdfjsLib.getDocument({ data: bytes.slice(0), password: password || undefined });
      S.jdoc = await task.promise;
      S.pages = S.jdoc.numPages;
      try { S.ldoc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true }); } catch (e) { S.ldoc = null; }
      try { var md = await S.jdoc.getMetadata(); S.meta = md.info || {}; } catch (e) { S.meta = {}; }
      for (var i = 1; i <= S.pages; i++) {
        var p = await S.jdoc.getPage(i);
        var vp = p.getViewport({ scale: 1 });
        S.pageSizes.push({ w: Math.round(vp.width), h: Math.round(vp.height) });
      }
      idle();
      return true;
    } catch (e) {
      idle();
      if (e && /password/i.test(String(e.name || e.message))) {
        var pw = window.prompt('This PDF is password protected. Enter its password to open it (it stays on this device):');
        if (pw) return loadPdf(file, pw);
        return false;
      }
      alert('That file could not be opened as a PDF.\n\n' + (e && e.message ? e.message : e));
      return false;
    }
  }
  function needFile() {
    app.innerHTML = '<h1>Choose a PDF first</h1><p class="lead">Every tool here works on a file from this device. Nothing is uploaded.</p>' +
      '<div class="card"><button class="btn" id="pickOne">Choose a PDF</button>' +
      note('Password-protected PDFs can be opened, viewed and printed. Editing them needs the password removed first, because the editor cannot write into an encrypted file.', 'warn') + '</div>';
    $('#pickOne').onclick = function () { pickPdf(function (f) { loadPdf(f).then(function (ok) { if (ok) route(); }); }); };
  }
  async function renderPage(pageNo, scale) {
    var page = await S.jdoc.getPage(pageNo);
    var vp = page.getViewport({ scale: scale || 1.2 });
    var c = document.createElement('canvas');
    c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    return c;
  }
  async function renderThumbs(host, onPick) {
    host.innerHTML = '';
    for (var i = 1; i <= S.pages; i++) {
      var c = await renderPage(i, 0.42);
      var d = document.createElement('div');
      d.className = 'thumb';
      d.dataset.page = String(i);
      d.innerHTML = '<div class="cap"><b>Page ' + i + '</b><span>' + S.pageSizes[i - 1].w + '×' + S.pageSizes[i - 1].h + '</span></div>';
      d.insertBefore(c, d.firstChild);
      if (onPick) d.onclick = function (ev) { onPick(this, ev); };
      host.appendChild(d);
    }
  }

  /* ---------- router ---------- */
  var ROUTES = {};
  function go(r) { if (location.hash.slice(1) === r) route(); else location.hash = r; }
  function route() {
    var r = (location.hash || '#/').slice(1) || '/';
    var f = ROUTES[r] || ROUTES['/'];
    app.innerHTML = '';
    f.render(app);
    if (f.wire) f.wire();
    backLabel.textContent = r === '/' ? 'YugLife OS' : 'Back';
    where.textContent = r === '/' ? 'PDF tools, on this device' : (f.title || '');
    window.scrollTo(0, 0);
  }
  backBtn.onclick = function () {
    var r = (location.hash || '#/').slice(1);
    if (r && r !== '/') { go('/'); return; }
    if (window.parent && window.parent !== window) { try { window.parent.postMessage({ type: 'yugpdf:back' }, '*'); } catch (e) {} }
    else if (history.length > 1) history.back();
  };
  window.addEventListener('hashchange', route);

  /* ---------- shared bits of UI ---------- */
  function head(title, lead) { return '<h1>' + esc(title) + '</h1><p class="lead">' + esc(lead) + '</p>'; }
  function tile(route, icon, title, sub) {
    return '<button class="tile" data-go="' + route + '"><span class="ic">' + icon + '</span><span><b>' + esc(title) + '</b><span class="sub">' + esc(sub) + '</span></span></button>';
  }
  var I = {
    view: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    pages: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="7" height="7"/><rect x="14" y="4" width="7" height="7"/><rect x="3" y="15" width="7" height="6"/><rect x="14" y="15" width="7" height="6"/></svg>',
    merge: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3v6a3 3 0 0 0 3 3h6"/><path d="M18 3v6a3 3 0 0 1-3 3H9"/><path d="M12 12v9"/></svg>',
    split: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v9"/><path d="M12 12l6 9"/><path d="M12 12L6 21"/></svg>',
    compress: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v6m0 0l3-3m-3 3L9 6"/><path d="M12 21v-6m0 0l3 3m-3-3l-3 3"/></svg>',
    rotate: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>',
    text: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h10M4 18h7"/></svg>',
    img: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5-6 6"/></svg>',
    sign: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 19c4-1 5-9 8-9s1 6 4 6 3-4 6-4"/></svg>',
    mark: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20l4-1 9-9-3-3-9 9z"/><path d="M14 7l3 3"/></svg>',
    info: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/></svg>',
    num: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 8V5l-2 1m0 12h3l-3 3h3m5-13v13m4-13v13"/></svg>',
    drop: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3c3 4 6 7 6 10a6 6 0 0 1-12 0c0-3 3-6 6-10z"/></svg>'
  };

  /* ---------- home ---------- */
  ROUTES['/'] = {
    title: 'Home',
    render: function (host) {
      host.innerHTML = head('YugPDF', 'Merge, split, rotate, compress, convert and edit PDFs. Everything runs in this browser on this device.') +
        (S.bytes ? '<div class="card"><div class="row"><b>' + esc(S.name) + '</b><span class="pill">' + S.pages + ' pages · ' + kb(S.bytes.length) + '</span>' +
          '<span class="grow"></span><button class="btn ghost" id="clearFile">Close file</button></div></div>' : '') +
        '<div class="sect">PDF management</div><div class="grid">' +
        tile('/view', I.view, 'View a PDF', 'Pages, zoom, search, print, page size and file details') +
        tile('/organize', I.pages, 'Organize pages', 'Delete, extract, duplicate, reorder and rotate pages') +
        tile('/merge', I.merge, 'Merge PDFs', 'Join several PDFs into one, in the order you set') +
        tile('/split', I.split, 'Split a PDF', 'Split by ranges, or one file per page') +
        tile('/compress', I.compress, 'Compress a PDF', 'Shrink a big PDF by rebuilding its pages as images') +
        tile('/rotate', I.rotate, 'Rotate pages', 'Turn all pages or only the ones you pick') +
        '</div>' +
        '<div class="sect">Conversion</div><div class="grid">' +
        tile('/img2pdf', I.img, 'Images to PDF', 'JPG or PNG pictures into one PDF') +
        tile('/pdf2img', I.img, 'PDF to images', 'Every page as a JPG or PNG, zipped') +
        tile('/pdf2text', I.text, 'PDF to text', 'Take the words out of a PDF') +
        tile('/pdf2doc', I.text, 'PDF to Word file', 'A .doc you can open in Word, text only') +
        tile('/txt2pdf', I.text, 'Text to PDF', 'A .txt file into a clean PDF') +
        '</div>' +
        '<div class="sect">Editing</div><div class="grid">' +
        tile('/addtext', I.text, 'Add text', 'Write text on the pages you choose') +
        tile('/addimg', I.img, 'Add an image', 'Place a picture on a page') +
        tile('/sign', I.sign, 'Signature', 'Draw a signature and place it on a page') +
        tile('/draw', I.mark, 'Draw, highlight, underline', 'Mark up a page with your finger or mouse') +
        tile('/watermark', I.drop, 'Watermark', 'A word across every page') +
        tile('/pagenum', I.num, 'Page numbers', 'Number the pages, bottom or top') +
        '</div>' +
        '<div class="sect">File details</div><div class="grid">' +
        tile('/info', I.info, 'File details', 'Size, page size and the PDF metadata') +
        '</div>' +
        note('A password-protected PDF can be viewed and printed here. To edit or merge it, remove its password in another app first: the editor cannot write into an encrypted file.', 'warn');
    },
    wire: function () {
      $$('[data-go]').forEach(function (b) { b.onclick = function () { go(b.getAttribute('data-go')); }; });
      var c = $('#clearFile');
      if (c) c.onclick = function () { S.bytes = null; S.name = ''; S.jdoc = null; S.ldoc = null; S.pages = 0; S.meta = null; S.pageSizes = []; route(); };
    }
  };

  window.YUGPDF = { S: S, esc: esc, busy: busy, idle: idle, kb: kb, note: note, download: download, outName: outName, readBytes: readBytes, pickPdf: pickPdf, pickImages: pickImages, loadPdf: loadPdf, needFile: needFile, renderPage: renderPage, renderThumbs: renderThumbs, go: go, route: route, ROUTES: ROUTES, head: head, tile: tile, I: I, $: $, $$: $$, app: app, BUILD: BUILD };
  $('#buildPill').textContent = 'Build ' + BUILD;
  /* inside YugLife OS the shell already draws the back button, so this app hides its own
     and leaves room for it; opened on its own, the back button stays. */
  if (window.parent && window.parent !== window) {
    document.body.classList.add('embedded');
    var bb = document.getElementById('backBtn');
    if (bb) bb.style.display = 'none';
  }
  route();
})();
/* YugPDF — viewer, file details, page organizer, rotate. */
(function () {
  'use strict';
  var Y = window.YUGPDF, R = Y.ROUTES, $ = Y.$, $$ = Y.$$, esc = Y.esc;
  var S = Y.S, busy = Y.busy, idle = Y.idle, kb = Y.kb, note = Y.note;

  function pageList(str, max) {
    var out = [], seen = {};
    String(str || '').split(',').forEach(function (part) {
      part = part.trim(); if (!part) return;
      var m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
        if (a > b) { var t = a; a = b; b = t; }
        for (var i = a; i <= b; i++) if (i >= 1 && i <= max && !seen[i]) { seen[i] = 1; out.push(i); }
      } else if (/^\d+$/.test(part)) {
        var n = parseInt(part, 10);
        if (n >= 1 && n <= max && !seen[n]) { seen[n] = 1; out.push(n); }
      }
    });
    return out;
  }
  function allPages() { var a = []; for (var i = 1; i <= S.pages; i++) a.push(i); return a; }
  function result(host, text, kind) {
    var d = document.createElement('div'); d.className = kind || 'ok'; d.innerHTML = text; host.appendChild(d);
  }
  Y.pageList = pageList; Y.allPages = allPages; Y.result = result;

  /* ================= VIEWER ================= */
  R['/view'] = {
    title: 'View a PDF',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = Y.head('View a PDF', S.name + ' · ' + S.pages + ' pages · ' + kb(S.bytes.length)) +
        '<div class="card"><div class="row">' +
        '<button class="btn ghost" id="zOut">Zoom out</button><span class="pill" id="zLbl">100%</span><button class="btn ghost" id="zIn">Zoom in</button>' +
        '<button class="btn ghost" id="pPrev">Previous</button><span class="pill" id="pLbl">1 / ' + S.pages + '</span><button class="btn ghost" id="pNext">Next</button>' +
        '<span class="grow"></span><button class="btn soft" id="doPrint">Print</button>' +
        '</div>' +
        '<div class="field"><label for="q">Search inside this PDF</label><div class="row"><input type="text" id="q" placeholder="Type a word"><button class="btn" id="doFind">Find</button></div><div id="qRes"></div></div>' +
        '</div><div class="viewer" id="viewer"></div>';
    },
    wire: function () {
      if (!S.bytes) return;
      var scale = 1, page = 1, box = $('#viewer');
      async function draw() {
        box.innerHTML = '';
        box.appendChild(await Y.renderPage(page, 1.25 * scale));
        $('#pLbl').textContent = page + ' / ' + S.pages;
        $('#zLbl').textContent = Math.round(scale * 100) + '%';
      }
      draw();
      $('#zIn').onclick = function () { scale = Math.min(3, scale + 0.25); draw(); };
      $('#zOut').onclick = function () { scale = Math.max(0.4, scale - 0.25); draw(); };
      $('#pPrev').onclick = function () { if (page > 1) { page--; draw(); } };
      $('#pNext').onclick = function () { if (page < S.pages) { page++; draw(); } };
      $('#doPrint').onclick = function () {
        var url = URL.createObjectURL(new Blob([S.bytes], { type: 'application/pdf' }));
        var w = window.open(url, '_blank');
        if (!w) { alert('The browser blocked the print window. Allow pop-ups for this page, or download the file and print it.'); return; }
        setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 900);
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      };
      $('#doFind').onclick = async function () {
        var q = $('#q').value.trim(), res = $('#qRes');
        if (!q) { res.innerHTML = ''; return; }
        busy('Searching…');
        var hits = [];
        try {
          for (var i = 1; i <= S.pages; i++) {
            var p = await S.jdoc.getPage(i);
            var tc = await p.getTextContent();
            var txt = tc.items.map(function (it) { return it.str; }).join(' ');
            var at = txt.toLowerCase().indexOf(q.toLowerCase());
            if (at !== -1) hits.push({ page: i, snip: txt.slice(Math.max(0, at - 40), at + q.length + 40) });
          }
        } catch (e) {}
        idle();
        res.innerHTML = hits.length
          ? '<div class="hint">' + hits.length + ' page' + (hits.length > 1 ? 's' : '') + ' contain “' + esc(q) + '”</div>' +
            hits.slice(0, 40).map(function (h) {
              return '<div class="frow"><b>Page ' + h.page + '</b><span>…' + esc(h.snip) + '…</span><button class="mini" data-pg="' + h.page + '">Open</button></div>';
            }).join('')
          : '<div class="hint">No page contains “' + esc(q) + '”. A scanned PDF has no searchable text.</div>';
        $$('[data-pg]', res).forEach(function (b) {
          b.onclick = function () { page = parseInt(b.getAttribute('data-pg'), 10); draw(); window.scrollTo(0, 0); };
        });
      };
    }
  };

  /* ================= FILE DETAILS ================= */
  R['/info'] = {
    title: 'File details',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      var m = S.meta || {}, sizes = {};
      S.pageSizes.forEach(function (s) { var k = s.w + '×' + s.h; sizes[k] = (sizes[k] || 0) + 1; });
      var rows = [
        ['File name', S.name],
        ['File size', kb(S.bytes.length) + ' (' + S.bytes.length.toLocaleString() + ' bytes)'],
        ['Pages', String(S.pages)],
        ['Page sizes', Object.keys(sizes).map(function (k) { return k + ' pt × ' + sizes[k] + ' page' + (sizes[k] > 1 ? 's' : ''); }).join(', ')],
        ['Title', m.Title || '—'], ['Author', m.Author || '—'], ['Subject', m.Subject || '—'],
        ['Creator', m.Creator || '—'], ['Producer', m.Producer || '—'],
        ['Created', m.CreationDate || '—'], ['Modified', m.ModDate || '—']
      ];
      host.innerHTML = Y.head('File details', 'What this PDF says about itself. Read from the file on this device.') +
        '<div class="card"><div class="kv">' + rows.map(function (r) {
          return '<b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + '</span>';
        }).join('') + '</div>' +
        note('Page sizes are in points (72 points = 1 inch). A4 is 595×842, Letter is 612×792.') +
        '</div><div class="card" style="margin-top:12px"><div class="row">' +
        '<button class="btn ghost" id="renameBtn">Save a copy with a new name</button></div></div>';
    },
    wire: function () {
      if (!S.bytes) return;
      $('#renameBtn').onclick = function () {
        var n = window.prompt('New file name (without .pdf):', (S.name || 'document').replace(/\.pdf$/i, ''));
        if (!n) return;
        var f = Y.download(S.bytes, String(n).replace(/\.pdf$/i, '') + '.pdf');
        alert('Saved as ' + f + '. Your browser puts it in Downloads.');
      };
    }
  };

  /* ================= ORGANIZE ================= */
  R['/organize'] = {
    title: 'Organize pages',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = Y.head('Organize pages', 'Tap pages to select them, then delete, duplicate, extract, reorder or rotate.') +
        '<div class="card"><div class="row">' +
        '<button class="btn ghost" id="selAll">Select all</button><button class="btn ghost" id="selNone">Select none</button>' +
        '<span class="pill" id="cnt">0 selected</span><span class="grow"></span>' +
        '<button class="btn ghost" id="mvL">Move left</button><button class="btn ghost" id="mvR">Move right</button>' +
        '<button class="btn ghost" id="rotL">Rotate left</button><button class="btn ghost" id="rotR">Rotate right</button>' +
        '<button class="btn ghost" id="dup">Duplicate</button><button class="btn ghost" id="ext">Save selected as new PDF</button>' +
        '<button class="btn danger" id="del">Delete selected</button><button class="btn" id="save">Save PDF</button>' +
        '</div><div class="hint">Saving writes a new PDF with the order and rotation you set here. Your original file is not changed.</div>' +
        '<div id="res"></div></div><div class="thumbs" id="thumbs"></div>';
    },
    wire: function () {
      if (!S.bytes) return;
      var order = allPages(), rot = {}, sel = {}, host = $('#thumbs');
      async function paint() {
        host.innerHTML = '';
        for (var i = 0; i < order.length; i++) {
          var src = order[i], c = await Y.renderPage(src, 0.42);
          var d = document.createElement('div');
          d.className = 'thumb' + (sel[i] ? ' sel' : '');
          d.innerHTML = '<div class="cap"><b>Page ' + src + '</b><span>' + (rot[i] || 0) + '°</span></div>';
          if (rot[i]) c.style.transform = 'rotate(' + rot[i] + 'deg)';
          d.insertBefore(c, d.firstChild);
          (function (idx) { d.onclick = function () { sel[idx] = !sel[idx]; paint(); }; })(i);
          host.appendChild(d);
        }
        $('#cnt').textContent = Object.keys(sel).filter(function (k) { return sel[k]; }).length + ' selected';
      }
      function selIdx() { return Object.keys(sel).filter(function (k) { return sel[k]; }).map(Number).sort(function (a, b) { return a - b; }); }
      paint();
      $('#selAll').onclick = function () { for (var i = 0; i < order.length; i++) sel[i] = true; paint(); };
      $('#selNone').onclick = function () { sel = {}; paint(); };
      $('#del').onclick = function () {
        var ix = selIdx();
        if (!ix.length) { alert('Select at least one page first.'); return; }
        if (ix.length >= order.length) { alert('That would delete every page. Keep at least one.'); return; }
        var keepO = [], keepR = {};
        for (var i = 0; i < order.length; i++) if (!sel[i]) { keepR[keepO.length] = rot[i]; keepO.push(order[i]); }
        order = keepO; rot = keepR; sel = {}; paint();
      };
      $('#dup').onclick = function () {
        var ix = selIdx();
        if (!ix.length) { alert('Select the pages you want to duplicate.'); return; }
        var newO = [], newR = {};
        for (var i = 0; i < order.length; i++) {
          newR[newO.length] = rot[i]; newO.push(order[i]);
          if (sel[i]) { newR[newO.length] = rot[i]; newO.push(order[i]); }
        }
        order = newO; rot = newR; sel = {}; paint();
      };
      $('#rotR').onclick = function () { var ix = selIdx(); if (!ix.length) return alert('Select pages first.'); ix.forEach(function (i) { rot[i] = ((rot[i] || 0) + 90) % 360; }); paint(); };
      $('#rotL').onclick = function () { var ix = selIdx(); if (!ix.length) return alert('Select pages first.'); ix.forEach(function (i) { rot[i] = ((rot[i] || 0) + 270) % 360; }); paint(); };
      $('#mvL').onclick = function () {
        var ix = selIdx(); if (!ix.length) return alert('Select pages first.');
        for (var k = 0; k < ix.length; k++) {
          var i = ix[k]; if (i === 0 || sel[i - 1]) continue;
          var t = order[i - 1]; order[i - 1] = order[i]; order[i] = t;
          var tr = rot[i - 1]; rot[i - 1] = rot[i]; rot[i] = tr;
          sel[i - 1] = true; delete sel[i];
        }
        paint();
      };
      $('#mvR').onclick = function () {
        var ix = selIdx().reverse(); if (!ix.length) return alert('Select pages first.');
        for (var k = 0; k < ix.length; k++) {
          var i = ix[k]; if (i === order.length - 1 || sel[i + 1]) continue;
          var t = order[i + 1]; order[i + 1] = order[i]; order[i] = t;
          var tr = rot[i + 1]; rot[i + 1] = rot[i]; rot[i] = tr;
          sel[i + 1] = true; delete sel[i];
        }
        paint();
      };
      async function build(only) {
        var out = await PDFLib.PDFDocument.create();
        var srcDoc = await PDFLib.PDFDocument.load(S.bytes, { ignoreEncryption: true });
        var slots = only || order.map(function (_, k) { return k; });
        var idxs = slots.map(function (k) { return order[k] - 1; });
        var pages = await out.copyPages(srcDoc, idxs);
        pages.forEach(function (p, k) {
          var deg = rot[slots[k]] || 0;
          if (deg) p.setRotation(PDFLib.degrees((p.getRotation().angle + deg) % 360));
          out.addPage(p);
        });
        return await out.save();
      }
      $('#ext').onclick = async function () {
        var ix = selIdx(); if (!ix.length) return alert('Select pages first.');
        busy('Building the new PDF…');
        try {
          var bytes = await build(ix); idle();
          Y.download(bytes, Y.outName('-selected'));
          result($('#res'), 'Saved ' + Y.outName('-selected') + ' with ' + ix.length + ' page' + (ix.length > 1 ? 's' : '') + '.');
        } catch (e) { idle(); result($('#res'), 'Could not build that PDF: ' + esc(e.message), 'err'); }
      };
      $('#save').onclick = async function () {
        busy('Saving the PDF…');
        try {
          var bytes = await build(null); idle();
          Y.download(bytes, Y.outName('-organized'));
          result($('#res'), 'Saved ' + Y.outName('-organized') + ' · ' + order.length + ' pages · ' + kb(bytes.length) + '.');
        } catch (e) { idle(); result($('#res'), 'Could not save: ' + esc(e.message), 'err'); }
      };
    }
  };

  /* ================= ROTATE ================= */
  R['/rotate'] = {
    title: 'Rotate pages',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = Y.head('Rotate pages', 'Turn every page, or only the pages you name.') +
        '<div class="card">' +
        '<div class="field"><label for="pg">Pages (leave empty for every page)</label><input type="text" id="pg" placeholder="1-3,7"></div>' +
        '<div class="field"><label for="deg">Turn</label><select id="deg"><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">90° anticlockwise</option></select></div>' +
        '<button class="btn" id="go">Rotate and save</button><div id="res"></div>' +
        '<div class="hint">Pages 1 to ' + S.pages + '. Example: 1-3,7 rotates pages 1, 2, 3 and 7.</div></div>';
    },
    wire: function () {
      if (!S.bytes) return;
      $('#go').onclick = async function () {
        var list = pageList($('#pg').value, S.pages);
        if (!list.length) list = allPages();
        var deg = parseInt($('#deg').value, 10);
        busy('Rotating…');
        try {
          var doc = await PDFLib.PDFDocument.load(S.bytes, { ignoreEncryption: true });
          var pages = doc.getPages();
          list.forEach(function (n) { var p = pages[n - 1]; p.setRotation(PDFLib.degrees((p.getRotation().angle + deg) % 360)); });
          var bytes = await doc.save(); idle();
          Y.download(bytes, Y.outName('-rotated'));
          result($('#res'), 'Rotated ' + list.length + ' page' + (list.length > 1 ? 's' : '') + ' by ' + deg + '°. Saved as ' + Y.outName('-rotated') + '.');
        } catch (e) { idle(); result($('#res'), 'Could not rotate: ' + esc(e.message), 'err'); }
      };
    }
  };
})();
/* YugPDF — merge, split, compress, and the conversions. */
(function () {
  'use strict';
  var Y = window.YUGPDF, R = Y.ROUTES, $ = Y.$, $$ = Y.$$, esc = Y.esc;
  var S = Y.S, busy = Y.busy, idle = Y.idle, kb = Y.kb, note = Y.note;
  var result = Y.result;

  function pickMany(cb) {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'application/pdf'; inp.multiple = true;
    inp.onchange = function () { if (inp.files && inp.files.length) cb(Array.prototype.slice.call(inp.files)); };
    inp.click();
  }
  async function canvasToBytes(canvas, type, quality) {
    return await new Promise(function (res) { canvas.toBlob(function (b) {
      var fr = new FileReader();
      fr.onload = function () { res(new Uint8Array(fr.result)); };
      fr.readAsArrayBuffer(b);
    }, type, quality); });
  }
  function baseName(n) { return String(n || 'file').replace(/\.[a-z0-9]+$/i, ''); }

  /* ================= MERGE ================= */
  R['/merge'] = {
    title: 'Merge PDFs',
    render: function (host) {
      host.innerHTML = Y.head('Merge PDFs', 'Add two or more PDFs, put them in order, and join them into one file.') +
        '<div class="card"><div class="row"><button class="btn" id="add">Add PDFs</button>' +
        '<button class="btn ghost" id="clr">Clear list</button><span class="pill" id="cnt">0 files</span>' +
        '<span class="grow"></span><button class="btn soft" id="go">Merge and save</button></div>' +
        '<div class="files" id="list"></div><div id="res"></div></div>';
    },
    wire: function () {
      var files = [];
      function paint() {
        var l = $('#list');
        l.innerHTML = files.length ? '' : '<div class="hint">No files yet. Tap Add PDFs.</div>';
        files.forEach(function (f, i) {
          var d = document.createElement('div');
          d.className = 'frow';
          d.innerHTML = '<b>' + (i + 1) + '.</b><span class="grow"><b>' + esc(f.name) + '</b><br><span>' + kb(f.size) + '</span></span>' +
            '<button class="mini" data-up="' + i + '">Up</button><button class="mini" data-dn="' + i + '">Down</button>' +
            '<button class="mini" data-rm="' + i + '">Remove</button>';
          l.appendChild(d);
        });
        $('#cnt').textContent = files.length + ' file' + (files.length === 1 ? '' : 's');
        $$('[data-up]', l).forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-up'); if (i > 0) { var t = files[i - 1]; files[i - 1] = files[i]; files[i] = t; paint(); } }; });
        $$('[data-dn]', l).forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-dn'); if (i < files.length - 1) { var t = files[i + 1]; files[i + 1] = files[i]; files[i] = t; paint(); } }; });
        $$('[data-rm]', l).forEach(function (b) { b.onclick = function () { files.splice(+b.getAttribute('data-rm'), 1); paint(); }; });
      }
      paint();
      $('#add').onclick = function () { pickMany(function (fs) { files = files.concat(fs); paint(); }); };
      $('#clr').onclick = function () { files = []; paint(); };
      $('#go').onclick = async function () {
        if (files.length < 2) { alert('Add at least two PDFs to merge.'); return; }
        busy('Merging ' + files.length + ' files…');
        try {
          var out = await PDFLib.PDFDocument.create();
          for (var i = 0; i < files.length; i++) {
            var bytes = await Y.readBytes(files[i]);
            var src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
            var pages = await out.copyPages(src, src.getPageIndices());
            pages.forEach(function (p) { out.addPage(p); });
          }
          var merged = await out.save(); idle();
          var name = baseName(files[0].name) + '-merged.pdf';
          Y.download(merged, name);
          result($('#res'), 'Merged ' + files.length + ' files into ' + name + ' · ' + out.getPageCount() + ' pages · ' + kb(merged.length) + '.');
        } catch (e) { idle(); result($('#res'), 'Could not merge: ' + esc(e.message) + '. A password-protected file has to be unlocked first.', 'err'); }
      };
    }
  };

  /* ================= SPLIT ================= */
  R['/split'] = {
    title: 'Split a PDF',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = Y.head('Split a PDF', S.name + ' · ' + S.pages + ' pages') +
        '<div class="card">' +
        '<div class="field"><label for="mode">How</label><select id="mode">' +
        '<option value="ranges">By ranges I type (each range becomes one PDF)</option>' +
        '<option value="each">One PDF for every page (zipped)</option>' +
        '<option value="every">Every N pages (zipped)</option></select></div>' +
        '<div class="field" id="rWrap"><label for="ranges">Ranges</label><input type="text" id="ranges" placeholder="1-3,4-9,10"><div class="hint">Commas separate the files. Pages 1 to ' + S.pages + '.</div></div>' +
        '<div class="field" id="nWrap" style="display:none"><label for="n">Pages per file</label><input type="number" id="n" value="2" min="1"></div>' +
        '<button class="btn" id="go">Split and save</button><div id="res"></div></div>';
    },
    wire: function () {
      if (!S.bytes) return;
      var mode = $('#mode');
      mode.onchange = function () {
        $('#rWrap').style.display = mode.value === 'ranges' ? '' : 'none';
        $('#nWrap').style.display = mode.value === 'every' ? '' : 'none';
      };
      $('#go').onclick = async function () {
        busy('Splitting…');
        try {
          var srcDoc = await PDFLib.PDFDocument.load(S.bytes, { ignoreEncryption: true });
          var groups = [];
          if (mode.value === 'ranges') {
            var txt = $('#ranges').value.trim();
            if (!txt) { idle(); result($('#res'), 'Type the ranges first, for example 1-3,4-9.', 'err'); return; }
            txt.split(',').forEach(function (part) {
              var g = Y.pageList(part, S.pages);
              if (g.length) groups.push(g);
            });
          } else if (mode.value === 'each') {
            for (var i = 1; i <= S.pages; i++) groups.push([i]);
          } else {
            var n = Math.max(1, parseInt($('#n').value, 10) || 1), cur = [];
            for (var j = 1; j <= S.pages; j++) { cur.push(j); if (cur.length === n) { groups.push(cur); cur = []; } }
            if (cur.length) groups.push(cur);
          }
          if (!groups.length) { idle(); result($('#res'), 'Nothing to split: no page matched.', 'err'); return; }
          if (groups.length === 1 && mode.value === 'ranges') {
            var one = await PDFLib.PDFDocument.create();
            var pp = await one.copyPages(srcDoc, groups[0].map(function (p) { return p - 1; }));
            pp.forEach(function (p) { one.addPage(p); });
            var b1 = await one.save(); idle();
            Y.download(b1, Y.outName('-pages-' + groups[0].join('-')));
            result($('#res'), 'Saved one PDF with pages ' + groups[0].join(', ') + '.');
            return;
          }
          var zip = new JSZip();
          for (var k = 0; k < groups.length; k++) {
            var d = await PDFLib.PDFDocument.create();
            var pages = await d.copyPages(srcDoc, groups[k].map(function (p) { return p - 1; }));
            pages.forEach(function (p) { d.addPage(p); });
            zip.file(baseName(S.name) + '-p' + groups[k][0] + (groups[k].length > 1 ? '-' + groups[k][groups[k].length - 1] : '') + '.pdf', await d.save());
          }
          var blob = await zip.generateAsync({ type: 'uint8array' });
          idle();
          Y.download(blob, baseName(S.name) + '-split.zip', 'application/zip');
          result($('#res'), 'Split into ' + groups.length + ' PDFs and zipped them as ' + baseName(S.name) + '-split.zip.');
        } catch (e) { idle(); result($('#res'), 'Could not split: ' + esc(e.message), 'err'); }
      };
    }
  };

  /* ================= COMPRESS ================= */
  R['/compress'] = {
    title: 'Compress a PDF',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = Y.head('Compress a PDF', S.name + ' · ' + kb(S.bytes.length) + ' · ' + S.pages + ' pages') +
        '<div class="card">' +
        '<div class="field"><label for="q">Image quality</label><select id="q">' +
        '<option value="0.55">Smaller file (55%)</option><option value="0.72" selected>Balanced (72%)</option><option value="0.88">Better looking (88%)</option></select></div>' +
        '<div class="field"><label for="dpi">Page sharpness</label><select id="dpi">' +
        '<option value="1">Normal (about 96 dpi)</option><option value="1.5" selected>Sharp (about 144 dpi)</option><option value="2.2">Very sharp (about 210 dpi)</option></select></div>' +
        '<button class="btn" id="go">Compress and save</button><div id="res"></div>' +
        note('How this works: every page is redrawn as a picture and put back into a new PDF. That is what makes a big file small, and it also turns any real text into a picture, so the result is no longer searchable or selectable. If you need the text to stay text, keep the original.', 'warn') +
        '</div>';
    },
    wire: function () {
      if (!S.bytes) return;
      $('#go').onclick = async function () {
        var q = parseFloat($('#q').value), dpi = parseFloat($('#dpi').value);
        busy('Compressing page 1 of ' + S.pages + '…');
        try {
          var out = await PDFLib.PDFDocument.create();
          for (var i = 1; i <= S.pages; i++) {
            busy('Compressing page ' + i + ' of ' + S.pages + '…');
            var c = await Y.renderPage(i, dpi);
            var jpg = await canvasToBytes(c, 'image/jpeg', q);
            var img = await out.embedJpg(jpg);
            var sz = S.pageSizes[i - 1];
            var page = out.addPage([sz.w, sz.h]);
            page.drawImage(img, { x: 0, y: 0, width: sz.w, height: sz.h });
          }
          var bytes = await out.save(); idle();
          var name = Y.outName('-compressed');
          Y.download(bytes, name);
          var pct = Math.round(100 - (bytes.length / S.bytes.length) * 100);
          result($('#res'), (pct > 0
            ? 'Compressed from ' + kb(S.bytes.length) + ' to ' + kb(bytes.length) + ' (' + pct + '% smaller). Saved as ' + name + '.'
            : 'The new file is ' + kb(bytes.length) + ', which is not smaller than the original ' + kb(S.bytes.length) + '. The original was already lean; keep it and delete this copy if you do not need it.'), pct > 0 ? 'ok' : 'warn');
        } catch (e) { idle(); result($('#res'), 'Could not compress: ' + esc(e.message), 'err'); }
      };
    }
  };

  /* ================= IMAGES TO PDF ================= */
  R['/img2pdf'] = {
    title: 'Images to PDF',
    render: function (host) {
      host.innerHTML = Y.head('Images to PDF', 'JPG or PNG pictures into one PDF, in the order you set.') +
        '<div class="card"><div class="row"><button class="btn" id="add">Add pictures</button>' +
        '<button class="btn ghost" id="clr">Clear</button><span class="pill" id="cnt">0 pictures</span><span class="grow"></span>' +
        '<button class="btn soft" id="go">Make the PDF</button></div>' +
        '<div class="field"><label for="fit">Page size</label><select id="fit">' +
        '<option value="a4">A4 page, picture fitted inside</option>' +
        '<option value="img">Page takes the picture size</option></select></div>' +
        '<div class="files" id="list"></div><div id="res"></div></div>';
    },
    wire: function () {
      var files = [];
      function paint() {
        var l = $('#list');
        l.innerHTML = files.length ? '' : '<div class="hint">No pictures yet.</div>';
        files.forEach(function (f, i) {
          var d = document.createElement('div');
          d.className = 'frow';
          d.innerHTML = '<b>' + (i + 1) + '.</b><span class="grow"><b>' + esc(f.name) + '</b><br><span>' + kb(f.size) + '</span></span>' +
            '<button class="mini" data-up="' + i + '">Up</button><button class="mini" data-dn="' + i + '">Down</button><button class="mini" data-rm="' + i + '">Remove</button>';
          l.appendChild(d);
        });
        $('#cnt').textContent = files.length + ' picture' + (files.length === 1 ? '' : 's');
        $$('[data-up]', l).forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-up'); if (i > 0) { var t = files[i - 1]; files[i - 1] = files[i]; files[i] = t; paint(); } }; });
        $$('[data-dn]', l).forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-dn'); if (i < files.length - 1) { var t = files[i + 1]; files[i + 1] = files[i]; files[i] = t; paint(); } }; });
        $$('[data-rm]', l).forEach(function (b) { b.onclick = function () { files.splice(+b.getAttribute('data-rm'), 1); paint(); }; });
      }
      paint();
      $('#add').onclick = function () { Y.pickImages(function (fs) { files = files.concat(fs); paint(); }); };
      $('#clr').onclick = function () { files = []; paint(); };
      $('#go').onclick = async function () {
        if (!files.length) { alert('Add at least one picture.'); return; }
        busy('Building the PDF…');
        try {
          var out = await PDFLib.PDFDocument.create();
          for (var i = 0; i < files.length; i++) {
            var bytes = await Y.readBytes(files[i]);
            var isPng = /png$/i.test(files[i].type) || /\.png$/i.test(files[i].name);
            var img = isPng ? await out.embedPng(bytes) : await out.embedJpg(bytes);
            if ($('#fit').value === 'img') {
              var p1 = out.addPage([img.width, img.height]);
              p1.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
            } else {
              var pw = 595.28, ph = 841.89, m = 24;
              var s = Math.min((pw - m * 2) / img.width, (ph - m * 2) / img.height);
              var w = img.width * s, h = img.height * s;
              var p2 = out.addPage([pw, ph]);
              p2.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
            }
          }
          var pdf = await out.save(); idle();
          Y.download(pdf, 'pictures.pdf');
          result($('#res'), 'Made pictures.pdf with ' + files.length + ' page' + (files.length > 1 ? 's' : '') + ' · ' + kb(pdf.length) + '.');
        } catch (e) { idle(); result($('#res'), 'Could not build the PDF: ' + esc(e.message) + '. PNG and JPG work; other picture types need converting first.', 'err'); }
      };
    }
  };

  /* ================= PDF TO IMAGES ================= */
  R['/pdf2img'] = {
    title: 'PDF to images',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = Y.head('PDF to images', S.name + ' · ' + S.pages + ' pages') +
        '<div class="card"><div class="field"><label for="fmt">Format</label><select id="fmt"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option></select></div>' +
        '<div class="field"><label for="dpi">Sharpness</label><select id="dpi"><option value="1.4">Normal</option><option value="2.2" selected>Sharp</option><option value="3">Very sharp (bigger files)</option></select></div>' +
        '<div class="field"><label for="pg">Pages (leave empty for all)</label><input type="text" id="pg" placeholder="1-3,7"></div>' +
        '<button class="btn" id="go">Make images and zip them</button><div id="res"></div></div>';
    },
    wire: function () {
      if (!S.bytes) return;
      $('#go').onclick = async function () {
        var list = Y.pageList($('#pg').value, S.pages); if (!list.length) list = Y.allPages();
        var fmt = $('#fmt').value, dpi = parseFloat($('#dpi').value);
        busy('Making image 1 of ' + list.length + '…');
        try {
          var zip = new JSZip();
          for (var i = 0; i < list.length; i++) {
            busy('Making image ' + (i + 1) + ' of ' + list.length + '…');
            var c = await Y.renderPage(list[i], dpi);
            var b = await canvasToBytes(c, fmt, 0.92);
            zip.file(baseName(S.name) + '-page-' + list[i] + (fmt === 'image/png' ? '.png' : '.jpg'), b);
          }
          var blob = await zip.generateAsync({ type: 'uint8array' }); idle();
          var name = baseName(S.name) + '-images.zip';
          Y.download(blob, name, 'application/zip');
          result($('#res'), 'Put ' + list.length + ' image' + (list.length > 1 ? 's' : '') + ' into ' + name + ' · ' + kb(blob.length) + '.');
        } catch (e) { idle(); result($('#res'), 'Could not make the images: ' + esc(e.message), 'err'); }
      };
    }
  };

  /* ================= PDF TO TEXT ================= */
  async function pageTexts() {
    var out = [];
    for (var i = 1; i <= S.pages; i++) {
      var p = await S.jdoc.getPage(i);
      var tc = await p.getTextContent();
      var line = '', lines = [], lastY = null;
      tc.items.forEach(function (it) {
        var y = it.transform ? Math.round(it.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) { lines.push(line); line = ''; }
        line += it.str + (it.hasEOL ? '' : ' ');
        lastY = y;
      });
      if (line) lines.push(line);
      out.push(lines.join('\n').replace(/[ \t]+/g, ' ').trim());
    }
    return out;
  }
  R['/pdf2text'] = {
    title: 'PDF to text',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = Y.head('PDF to text', 'Take the words out of this PDF. Works for PDFs that have real text; a scan has no text to take.') +
        '<div class="card"><div class="row"><button class="btn" id="go">Read the text</button>' +
        '<button class="btn ghost" id="dl">Download as .txt</button><button class="btn ghost" id="copy">Copy all</button></div>' +
        '<div class="field"><label for="out">Text</label><textarea id="out" rows="14" readonly placeholder="Press Read the text"></textarea></div>' +
        '<div id="res"></div></div>';
    },
    wire: function () {
      if (!S.bytes) return;
      var all = '';
      $('#go').onclick = async function () {
        busy('Reading the text…');
        try {
          var texts = await pageTexts(); idle();
          all = texts.map(function (t, i) { return '--- Page ' + (i + 1) + ' ---\n' + t; }).join('\n\n');
          $('#out').value = all;
          var chars = all.replace(/--- Page \d+ ---/g, '').trim().length;
          result($('#res'), chars ? 'Read ' + chars.toLocaleString() + ' characters from ' + S.pages + ' pages.' :
            'No text found. This PDF is probably a scan (pictures of pages), so there are no words to read.', chars ? 'ok' : 'warn');
        } catch (e) { idle(); result($('#res'), 'Could not read the text: ' + esc(e.message), 'err'); }
      };
      $('#dl').onclick = function () {
        if (!all) { alert('Press Read the text first.'); return; }
        Y.download(new TextEncoder().encode(all), baseName(S.name) + '.txt', 'text/plain');
      };
      $('#copy').onclick = async function () {
        if (!all) { alert('Press Read the text first.'); return; }
        try { await navigator.clipboard.writeText(all); result($('#res'), 'Copied all the text.'); }
        catch (e) { $('#out').select(); document.execCommand('copy'); result($('#res'), 'Copied all the text.'); }
      };
    }
  };

  /* ================= PDF TO WORD FILE ================= */
  R['/pdf2doc'] = {
    title: 'PDF to Word file',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = Y.head('PDF to Word file', 'A .doc file that Word and Google Docs can open. The words come across; the original layout does not.') +
        '<div class="card"><button class="btn" id="go">Make the .doc file</button><div id="res"></div>' +
        note('Why the layout is not kept: a PDF stores text as placed pieces, not as paragraphs. This tool rebuilds the words into plain paragraphs, so tables and columns come out as running text. For a picture-perfect copy, use PDF to images instead.', 'warn') +
        '</div>';
    },
    wire: function () {
      if (!S.bytes) return;
      $('#go').onclick = async function () {
        busy('Building the .doc file…');
        try {
          var texts = await pageTexts(); idle();
          var body = texts.map(function (t, i) {
            return '<h3>Page ' + (i + 1) + '</h3>' + t.split('\n').filter(function (l) { return l.trim(); })
              .map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
          }).join('');
          var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">' +
            '<head><meta charset="utf-8"><title>' + esc(baseName(S.name)) + '</title></head><body>' + body + '</body></html>';
          Y.download(new TextEncoder().encode(html), baseName(S.name) + '.doc', 'application/msword');
          result($('#res'), 'Saved ' + baseName(S.name) + '.doc. Open it in Word or Google Docs.');
        } catch (e) { idle(); result($('#res'), 'Could not build the file: ' + esc(e.message), 'err'); }
      };
    }
  };

  /* ================= TEXT TO PDF ================= */
  R['/txt2pdf'] = {
    title: 'Text to PDF',
    render: function (host) {
      host.innerHTML = Y.head('Text to PDF', 'A .txt file or typed words into a clean A4 PDF.') +
        '<div class="card"><div class="row"><button class="btn ghost" id="pick">Choose a .txt file</button></div>' +
        '<div class="field"><label for="t">Text</label><textarea id="t" rows="10" placeholder="Type or paste, or choose a .txt file"></textarea></div>' +
        '<div class="field"><label for="sz">Text size</label><select id="sz"><option value="10">10 pt</option><option value="11" selected>11 pt</option><option value="13">13 pt</option></select></div>' +
        '<button class="btn" id="go">Make the PDF</button><div id="res"></div></div>';
    },
    wire: function () {
      $('#pick').onclick = function () {
        var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.txt,text/plain';
        inp.onchange = function () {
          var f = inp.files[0]; if (!f) return;
          var fr = new FileReader();
          fr.onload = function () { $('#t').value = String(fr.result || ''); };
          fr.readAsText(f);
        };
        inp.click();
      };
      $('#go').onclick = async function () {
        var text = $('#t').value;
        if (!text.trim()) { alert('Type something first.'); return; }
        busy('Making the PDF…');
        try {
          var size = parseInt($('#sz').value, 10);
          var doc = await PDFLib.PDFDocument.create();
          var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
          var pw = 595.28, ph = 841.89, m = 56, lh = size * 1.5, maxW = pw - m * 2;
          var page = doc.addPage([pw, ph]), y = ph - m;
          function newPage() { page = doc.addPage([pw, ph]); y = ph - m; }
          function safe(s) { return s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\x20-\x7E\n]/g, '?'); }
          var paras = safe(text).split(/\r?\n/);
          for (var i = 0; i < paras.length; i++) {
            var words = paras[i].split(/\s+/).filter(Boolean), line = '';
            if (!words.length) { y -= lh; if (y < m) newPage(); continue; }
            for (var w = 0; w < words.length; w++) {
              var test = line ? line + ' ' + words[w] : words[w];
              if (font.widthOfTextAtSize(test, size) > maxW && line) {
                page.drawText(line, { x: m, y: y, size: size, font: font, color: PDFLib.rgb(0.06, 0.09, 0.16) });
                y -= lh; line = words[w];
                if (y < m) newPage();
              } else line = test;
            }
            if (line) {
              page.drawText(line, { x: m, y: y, size: size, font: font, color: PDFLib.rgb(0.06, 0.09, 0.16) });
              y -= lh;
              if (y < m) newPage();
            }
          }
          var bytes = await doc.save(); idle();
          Y.download(bytes, 'text.pdf');
          result($('#res'), 'Made text.pdf with ' + doc.getPageCount() + ' page' + (doc.getPageCount() > 1 ? 's' : '') + ' · ' + kb(bytes.length) + '.');
        } catch (e) { idle(); result($('#res'), 'Could not make the PDF: ' + esc(e.message), 'err'); }
      };
    }
  };
})();
/* YugPDF — watermark, page numbers, text, images, signature, and drawing. */
(function () {
  'use strict';
  var Y = window.YUGPDF, R = Y.ROUTES, $ = Y.$, $$ = Y.$$, esc = Y.esc;
  var S = Y.S, busy = Y.busy, idle = Y.idle, kb = Y.kb, note = Y.note, result = Y.result;

  function hexToRgb(hex) {
    var h = String(hex || '#000000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }
  function targets() {
    var list = Y.pageList($('#pg') ? $('#pg').value : '', S.pages);
    return list.length ? list : Y.allPages();
  }
  function pickerHost(title, lead, body) {
    return Y.head(title, lead) + '<div class="card">' + body + '<div id="res"></div></div>';
  }

  /* ================= WATERMARK ================= */
  R['/watermark'] = {
    title: 'Watermark',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = pickerHost('Watermark', 'A word across the pages, light enough to read through.',
        '<div class="field"><label for="w">Word or short line</label><input type="text" id="w" value="DRAFT"></div>' +
        '<div class="field"><label for="pg">Pages (leave empty for all)</label><input type="text" id="pg" placeholder="all"></div>' +
        '<div class="field"><label for="op">Strength: <span id="opv">14%</span></label><input type="range" id="op" min="5" max="40" value="14"></div>' +
        '<div class="field"><label for="col">Colour</label><input type="color" id="col" value="#64748b"></div>' +
        '<button class="btn" id="go">Add the watermark</button>');
    },
    wire: function () {
      if (!S.bytes) return;
      var op = $('#op');
      op.oninput = function () { $('#opv').textContent = op.value + '%'; };
      $('#go').onclick = async function () {
        var w = $('#w').value.trim();
        if (!w) { alert('Type the word first.'); return; }
        busy('Adding the watermark…');
        try {
          var doc = await PDFLib.PDFDocument.load(S.bytes, { ignoreEncryption: true });
          var font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
          var pages = doc.getPages(), list = targets();
          var color = hexToRgb($('#col').value), alpha = parseInt(op.value, 10) / 100;
          list.forEach(function (n) {
            var p = pages[n - 1];
            var size = Math.max(18, Math.min(p.getWidth(), p.getHeight()) / Math.max(6, w.length * 0.62));
            var tw = font.widthOfTextAtSize(w, size);
            p.drawText(w, {
              x: (p.getWidth() - tw * 0.72) / 2, y: p.getHeight() / 2 - size / 3,
              size: size, font: font, color: color, opacity: alpha, rotate: PDFLib.degrees(45)
            });
          });
          var bytes = await doc.save(); idle();
          Y.download(bytes, Y.outName('-watermark'));
          result($('#res'), 'Watermarked ' + list.length + ' page' + (list.length > 1 ? 's' : '') + ' and saved ' + Y.outName('-watermark') + '.');
        } catch (e) { idle(); result($('#res'), 'Could not add the watermark: ' + esc(e.message), 'err'); }
      };
    }
  };

  /* ================= PAGE NUMBERS ================= */
  R['/pagenum'] = {
    title: 'Page numbers',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = pickerHost('Page numbers', 'Number the pages of this PDF.',
        '<div class="field"><label for="fmt">Style</label><select id="fmt">' +
        '<option value="n">1</option><option value="of" selected>1 of N</option><option value="page">Page 1</option><option value="pof">Page 1 of N</option></select></div>' +
        '<div class="field"><label for="pos">Where</label><select id="pos">' +
        '<option value="bc" selected>Bottom centre</option><option value="br">Bottom right</option><option value="bl">Bottom left</option>' +
        '<option value="tc">Top centre</option><option value="tr">Top right</option></select></div>' +
        '<div class="field"><label for="skip">Skip the first page</label><select id="skip"><option value="no">No</option><option value="yes">Yes</option></select></div>' +
        '<div class="field"><label for="sz">Text size</label><select id="sz"><option value="9">9 pt</option><option value="10" selected>10 pt</option><option value="12">12 pt</option></select></div>' +
        '<button class="btn" id="go">Add numbers</button>');
    },
    wire: function () {
      if (!S.bytes) return;
      $('#go').onclick = async function () {
        busy('Numbering the pages…');
        try {
          var doc = await PDFLib.PDFDocument.load(S.bytes, { ignoreEncryption: true });
          var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
          var pages = doc.getPages(), fmt = $('#fmt').value, pos = $('#pos').value;
          var skip = $('#skip').value === 'yes' ? 1 : 0, size = parseInt($('#sz').value, 10);
          pages.forEach(function (p, i) {
            if (i < skip) return;
            var n = i + 1, total = pages.length;
            var label = fmt === 'n' ? String(n) : fmt === 'of' ? n + ' of ' + total : fmt === 'page' ? 'Page ' + n : 'Page ' + n + ' of ' + total;
            var tw = font.widthOfTextAtSize(label, size);
            var x = pos === 'bc' || pos === 'tc' ? (p.getWidth() - tw) / 2
              : pos === 'br' || pos === 'tr' ? p.getWidth() - tw - 36 : 36;
            var y = pos.charAt(0) === 't' ? p.getHeight() - 30 : 24;
            p.drawText(label, { x: x, y: y, size: size, font: font, color: PDFLib.rgb(0.32, 0.36, 0.44) });
          });
          var bytes = await doc.save(); idle();
          Y.download(bytes, Y.outName('-numbered'));
          result($('#res'), 'Numbered ' + (pages.length - skip) + ' page' + (pages.length - skip === 1 ? '' : 's') + ' and saved ' + Y.outName('-numbered') + '.');
        } catch (e) { idle(); result($('#res'), 'Could not number the pages: ' + esc(e.message), 'err'); }
      };
    }
  };

  /* ================= ADD TEXT ================= */
  R['/addtext'] = {
    title: 'Add text',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = pickerHost('Add text', 'Write text on the pages you choose. Place it by percentage from the left and from the top.',
        '<div class="field"><label for="t">Text</label><input type="text" id="t" placeholder="For example: Paid on 16 Dec"></div>' +
        '<div class="field"><label for="pg">Pages (leave empty for all)</label><input type="text" id="pg" placeholder="all"></div>' +
        '<div class="field"><label for="x">From left (%)</label><input type="number" id="x" value="12" min="0" max="100"></div>' +
        '<div class="field"><label for="y">From top (%)</label><input type="number" id="y" value="88" min="0" max="100"></div>' +
        '<div class="field"><label for="sz">Text size</label><input type="number" id="sz" value="14" min="6" max="72"></div>' +
        '<div class="field"><label for="col">Colour</label><input type="color" id="col" value="#0f172a"></div>' +
        '<button class="btn" id="go">Write it on the PDF</button>');
    },
    wire: function () {
      if (!S.bytes) return;
      $('#go').onclick = async function () {
        var t = $('#t').value;
        if (!t.trim()) { alert('Type the text first.'); return; }
        busy('Writing the text…');
        try {
          var doc = await PDFLib.PDFDocument.load(S.bytes, { ignoreEncryption: true });
          var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
          var pages = doc.getPages(), list = targets();
          var xp = parseFloat($('#x').value) / 100, yp = parseFloat($('#y').value) / 100;
          var size = parseFloat($('#sz').value), color = hexToRgb($('#col').value);
          var safe = String(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[^\x20-\x7E]/g, '?');
          list.forEach(function (n) {
            var p = pages[n - 1];
            p.drawText(safe, { x: p.getWidth() * xp, y: p.getHeight() * (1 - yp), size: size, font: font, color: color });
          });
          var bytes = await doc.save(); idle();
          Y.download(bytes, Y.outName('-text'));
          result($('#res'), 'Wrote the text on ' + list.length + ' page' + (list.length > 1 ? 's' : '') + ' and saved ' + Y.outName('-text') + '.');
        } catch (e) { idle(); result($('#res'), 'Could not write the text: ' + esc(e.message), 'err'); }
      };
    }
  };

  /* ================= ADD IMAGE ================= */
  R['/addimg'] = {
    title: 'Add an image',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = pickerHost('Add an image', 'Place a picture on a page of this PDF.',
        '<div class="row"><button class="btn ghost" id="pick">Choose a picture</button><span class="pill" id="picked">none</span></div>' +
        '<div class="field"><label for="pg">Page</label><input type="number" id="pg" value="1" min="1" max="' + S.pages + '"></div>' +
        '<div class="field"><label for="w">Width (% of the page)</label><input type="number" id="w" value="40" min="5" max="100"></div>' +
        '<div class="field"><label for="x">From left (%)</label><input type="number" id="x" value="30" min="0" max="100"></div>' +
        '<div class="field"><label for="y">From top (%)</label><input type="number" id="y" value="70" min="0" max="100"></div>' +
        '<button class="btn" id="go">Place the picture</button>');
    },
    wire: function () {
      if (!S.bytes) return;
      var file = null;
      $('#pick').onclick = function () {
        Y.pickImages(function (fs) { file = fs[0]; $('#picked').textContent = file.name; });
      };
      $('#go').onclick = async function () {
        if (!file) { alert('Choose a picture first.'); return; }
        busy('Placing the picture…');
        try {
          var doc = await PDFLib.PDFDocument.load(S.bytes, { ignoreEncryption: true });
          var bytes = await Y.readBytes(file);
          var isPng = /png$/i.test(file.type) || /\.png$/i.test(file.name);
          var img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
          var pages = doc.getPages();
          var n = Math.min(pages.length, Math.max(1, parseInt($('#pg').value, 10) || 1));
          var p = pages[n - 1];
          var w = p.getWidth() * (parseFloat($('#w').value) / 100);
          var h = w * (img.height / img.width);
          var x = p.getWidth() * (parseFloat($('#x').value) / 100);
          var y = p.getHeight() * (1 - parseFloat($('#y').value) / 100) - h;
          p.drawImage(img, { x: x, y: Math.max(0, y), width: w, height: h });
          var out = await doc.save(); idle();
          Y.download(out, Y.outName('-image'));
          result($('#res'), 'Placed the picture on page ' + n + ' and saved ' + Y.outName('-image') + '.');
        } catch (e) { idle(); result($('#res'), 'Could not place the picture: ' + esc(e.message) + '. PNG and JPG work.', 'err'); }
      };
    }
  };

  /* ================= SIGNATURE ================= */
  R['/sign'] = {
    title: 'Signature',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = pickerHost('Signature', 'Draw your signature with a finger or the mouse, then place it on a page.',
        '<canvas class="pad" id="pad" width="900" height="320"></canvas>' +
        '<div class="row" style="margin-top:10px"><button class="btn ghost" id="clr">Clear</button>' +
        '<span class="pill">Draw inside the box</span></div>' +
        '<div class="field"><label for="pg">Page</label><input type="number" id="pg" value="1" min="1" max="' + S.pages + '"></div>' +
        '<div class="field"><label for="w">Width (% of the page)</label><input type="number" id="w" value="30" min="5" max="90"></div>' +
        '<div class="field"><label for="x">From left (%)</label><input type="number" id="x" value="60" min="0" max="100"></div>' +
        '<div class="field"><label for="y">From top (%)</label><input type="number" id="y" value="80" min="0" max="100"></div>' +
        '<button class="btn" id="go">Sign the page</button>');
    },
    wire: function () {
      if (!S.bytes) return;
      var pad = $('#pad'), ctx = pad.getContext('2d'), drawing = false, dirty = false;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, pad.width, pad.height);
      ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b1220';
      function pos(ev) {
        var r = pad.getBoundingClientRect();
        var t = ev.touches ? ev.touches[0] : ev;
        return { x: (t.clientX - r.left) * (pad.width / r.width), y: (t.clientY - r.top) * (pad.height / r.height) };
      }
      function start(ev) { ev.preventDefault(); drawing = true; dirty = true; var p = pos(ev); ctx.beginPath(); ctx.moveTo(p.x, p.y); }
      function move(ev) { if (!drawing) return; ev.preventDefault(); var p = pos(ev); ctx.lineTo(p.x, p.y); ctx.stroke(); }
      function end() { drawing = false; }
      pad.addEventListener('mousedown', start); pad.addEventListener('mousemove', move);
      window.addEventListener('mouseup', end);
      pad.addEventListener('touchstart', start, { passive: false });
      pad.addEventListener('touchmove', move, { passive: false });
      pad.addEventListener('touchend', end);
      $('#clr').onclick = function () { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, pad.width, pad.height); dirty = false; };
      $('#go').onclick = async function () {
        if (!dirty) { alert('Draw your signature in the box first.'); return; }
        busy('Adding the signature…');
        try {
          /* trim the empty white around the strokes so the signature sits tight on the page */
          var data = ctx.getImageData(0, 0, pad.width, pad.height).data;
          var minX = pad.width, minY = pad.height, maxX = 0, maxY = 0;
          for (var y = 0; y < pad.height; y++) {
            for (var x = 0; x < pad.width; x++) {
              var i = (y * pad.width + x) * 4;
              if (data[i] < 240 || data[i + 1] < 240 || data[i + 2] < 240) {
                if (x < minX) minX = x; if (x > maxX) maxX = x;
                if (y < minY) minY = y; if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX <= minX || maxY <= minY) { idle(); alert('The box looks empty. Draw your signature again.'); return; }
          var pad2 = 6;
          minX = Math.max(0, minX - pad2); minY = Math.max(0, minY - pad2);
          maxX = Math.min(pad.width - 1, maxX + pad2); maxY = Math.min(pad.height - 1, maxY + pad2);
          var cut = document.createElement('canvas');
          cut.width = maxX - minX; cut.height = maxY - minY;
          cut.getContext('2d').drawImage(pad, minX, minY, cut.width, cut.height, 0, 0, cut.width, cut.height);
          var png = await new Promise(function (res) { cut.toBlob(function (b) {
            var fr = new FileReader(); fr.onload = function () { res(new Uint8Array(fr.result)); }; fr.readAsArrayBuffer(b);
          }, 'image/png'); });
          var doc = await PDFLib.PDFDocument.load(S.bytes, { ignoreEncryption: true });
          var img = await doc.embedPng(png);
          var pages = doc.getPages();
          var n = Math.min(pages.length, Math.max(1, parseInt($('#pg').value, 10) || 1));
          var p = pages[n - 1];
          var w = p.getWidth() * (parseFloat($('#w').value) / 100);
          var h = w * (cut.height / cut.width);
          var x = p.getWidth() * (parseFloat($('#x').value) / 100);
          var y = p.getHeight() * (1 - parseFloat($('#y').value) / 100) - h;
          p.drawImage(img, { x: x, y: Math.max(0, y), width: w, height: h });
          var out = await doc.save(); idle();
          Y.download(out, Y.outName('-signed'));
          result($('#res'), 'Signed page ' + n + ' and saved ' + Y.outName('-signed') + '.');
        } catch (e) { idle(); result($('#res'), 'Could not add the signature: ' + esc(e.message), 'err'); }
      };
    }
  };

  /* ================= DRAW / HIGHLIGHT / UNDERLINE ================= */
  R['/draw'] = {
    title: 'Draw on a page',
    render: function (host) {
      if (!S.bytes) { Y.needFile(); return; }
      host.innerHTML = pickerHost('Draw, highlight, underline', 'Mark up one page with a pen, a highlighter or an underline. The marks are added on top of the page.',
        '<div class="row"><button class="btn ghost" id="pPrev">&larr; Page</button><span class="pill" id="pLbl">1 / ' + S.pages + '</span>' +
        '<button class="btn ghost" id="pNext">Page &rarr;</button><span class="grow"></span>' +
        '<select id="tool"><option value="pen">Pen</option><option value="high">Highlighter</option><option value="under">Underline</option></select>' +
        '<input type="color" id="col" value="#dc2626" style="width:46px;padding:2px;height:34px">' +
        '<select id="wid"><option value="2">Thin</option><option value="4" selected>Normal</option><option value="8">Thick</option></select>' +
        '<button class="btn ghost" id="undo">Undo</button><button class="btn ghost" id="clr">Clear page</button>' +
        '<button class="btn" id="go">Save the PDF</button></div>' +
        '<div style="position:relative;display:inline-block;margin-top:10px;max-width:100%">' +
        '<div id="pageBox" style="position:relative;line-height:0"></div></div>' +
        note('Marks are saved as an overlay on top of the page, so the original text stays sharp and selectable.'));
    },
    wire: function () {
      if (!S.bytes) return;
      var page = 1, overlay = null, octx = null, drawing = false, startPt = null, marks = [];
      var box = $('#pageBox');
      async function paint() {
        $('#pLbl').textContent = page + ' / ' + S.pages;
        box.innerHTML = '';
        var c = await Y.renderPage(page, 1.15);
        c.style.maxWidth = '100%';
        var wrap = document.createElement('div');
        wrap.style.position = 'relative';
        wrap.appendChild(c);
        overlay = document.createElement('canvas');
        overlay.width = c.width; overlay.height = c.height;
        overlay.style.position = 'absolute'; overlay.style.left = '0'; overlay.style.top = '0';
        overlay.style.width = '100%'; overlay.style.height = '100%'; overlay.style.touchAction = 'none';
        wrap.appendChild(overlay);
        box.appendChild(wrap);
        octx = overlay.getContext('2d');
        marks = [];
        wireOverlay();
      }
      function wireOverlay() {
        function pt(ev) {
          var r = overlay.getBoundingClientRect();
          var t = ev.touches ? ev.touches[0] : ev;
          return { x: (t.clientX - r.left) * (overlay.width / r.width), y: (t.clientY - r.top) * (overlay.height / r.height) };
        }
        overlay.addEventListener('mousedown', function (ev) { ev.preventDefault(); drawing = true; startPt = pt(ev); if ($('#tool').value === 'pen' || $('#tool').value === 'high') { octx.beginPath(); octx.moveTo(startPt.x, startPt.y); } });
        overlay.addEventListener('mousemove', function (ev) {
          if (!drawing) return; ev.preventDefault();
          var p = pt(ev);
          if ($('#tool').value === 'pen') { octx.strokeStyle = $('#col').value; octx.lineWidth = parseInt($('#wid').value, 10) * 2; octx.lineCap = 'round'; octx.lineJoin = 'round'; octx.strokeStyle = $('#col').value; octx.lineTo(p.x, p.y); octx.stroke(); }
          else if ($('#tool').value === 'high') { octx.strokeStyle = 'rgba(250,204,21,.45)'; octx.lineWidth = 26; octx.lineCap = 'butt'; octx.lineTo(p.x, p.y); octx.stroke(); }
        });
        function done(ev) {
          if (!drawing) return; drawing = false;
          var t = $('#tool').value;
          if (t === 'under') {
            var p = ev && ev.clientX !== undefined ? pt(ev) : startPt;
            octx.strokeStyle = $('#col').value; octx.lineWidth = Math.max(2, parseInt($('#wid').value, 10)); octx.lineCap = 'round';
            octx.beginPath(); octx.moveTo(startPt.x, startPt.y); octx.lineTo(p.x, p.y); octx.stroke();
          }
          if (t === 'pen' || t === 'high') {
            marks.push(1);
            if (t === 'high') octx.strokeStyle = 'rgba(250,204,21,.45)';
          } else marks.push(1);
        }
        overlay.addEventListener('mouseup', done);
        overlay.addEventListener('mouseleave', function (ev) { if (drawing) done(ev); });
        overlay.addEventListener('touchstart', function (ev) { ev.preventDefault(); drawing = true; startPt = pt(ev); octx.beginPath(); octx.moveTo(startPt.x, startPt.y); }, { passive: false });
        overlay.addEventListener('touchmove', function (ev) {
          if (!drawing) return; ev.preventDefault();
          var p = pt(ev), t = $('#tool').value;
          if (t === 'pen') { octx.strokeStyle = $('#col').value; octx.lineWidth = parseInt($('#wid').value, 10) * 2; octx.lineCap = 'round'; octx.lineTo(p.x, p.y); octx.stroke(); }
          else if (t === 'high') { octx.strokeStyle = 'rgba(250,204,21,.45)'; octx.lineWidth = 26; octx.lineCap = 'butt'; octx.lineTo(p.x, p.y); octx.stroke(); }
        }, { passive: false });
        overlay.addEventListener('touchend', function (ev) { if (drawing) { drawing = false; if ($('#tool').value === 'under') { octx.strokeStyle = $('#col').value; octx.lineWidth = Math.max(2, parseInt($('#wid').value, 10)); octx.beginPath(); octx.moveTo(startPt.x, startPt.y); octx.lineTo(startPt.x + 120, startPt.y); octx.stroke(); } marks.push(1); } });
      }
      paint();
      $('#pPrev').onclick = function () { if (page > 1) { page--; paint(); } };
      $('#pNext').onclick = function () { if (page < S.pages) { page++; paint(); } };
      $('#clr').onclick = function () { if (octx) { octx.clearRect(0, 0, overlay.width, overlay.height); marks = []; } };
      $('#undo').onclick = function () { if (!marks.length) return; marks.pop(); if (!marks.length) { octx.clearRect(0, 0, overlay.width, overlay.height); } };
      $('#go').onclick = async function () {
        if (!marks.length) { alert('Draw something on the page first.'); return; }
        busy('Saving the marks…');
        try {
          var png = await new Promise(function (res) { overlay.toBlob(function (b) {
            var fr = new FileReader(); fr.onload = function () { res(new Uint8Array(fr.result)); }; fr.readAsArrayBuffer(b);
          }, 'image/png'); });
          var doc = await PDFLib.PDFDocument.load(S.bytes, { ignoreEncryption: true });
          var img = await doc.embedPng(png);
          var p = doc.getPages()[page - 1];
          p.drawImage(img, { x: 0, y: 0, width: p.getWidth(), height: p.getHeight() });
          var out = await doc.save(); idle();
          Y.download(out, Y.outName('-marked'));
          result($('#res'), 'Saved the marks on page ' + page + ' as ' + Y.outName('-marked') + '.');
        } catch (e) { idle(); result($('#res'), 'Could not save the marks: ' + esc(e.message), 'err'); }
      };
    }
  };
})();
