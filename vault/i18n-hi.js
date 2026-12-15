/* YugLife OS Pro - Vault, Hindi layer.
   The old Vault page writes its labels in English. This file holds the Hindi wording for
   every label it shows, and swaps it in when the shell is in Hindi. The records themselves
   are never touched: only exact UI labels are replaced, and the card titles (what the person
   typed) are skipped. */
(function () {
  'use strict';
  var HI = {
  "1 Minute": "1 मिनट",
  "15 Minutes": "15 मिनट",
  "30 Minutes": "30 मिनट",
  "5 Minutes": "5 मिनट",
  "A → Z": "अ → ज्ञ",
  "Z → A": "ज्ञ → अ",
  "About Us": "हमारे बारे में",
  "Add Entry": "प्रविष्टि जोड़ें",
  "Add Item": "आइटम जोड़ें",
  "Address & ID Details": "पता और पहचान का विवरण",
  "All Categories": "सभी श्रेणियाँ",
  "All Records": "सभी रिकॉर्ड",
  "All data encrypted locally with AES-GCM": "सारा डेटा इसी डिवाइस पर AES-GCM से एन्क्रिप्ट रहता है",
  "Auto-Lock Timeout": "अपने आप लॉक होने का समय",
  "Auto-lock timeout updated": "ऑटो-लॉक का समय बदल गया",
  "Backup exported successfully": "बैकअप एक्सपोर्ट हो गया",
  "Banking & Finance": "बैंकिंग और वित्त",
  "CVV": "CVV",
  "Card Nickname (e.g. HDFC Credit)": "कार्ड का नाम (जैसे HDFC क्रेडिट)",
  "Card Number": "कार्ड नंबर",
  "Copy": "कॉपी करें",
  "Copy or paste raw JSON text data for offline storage.": "ऑफ़लाइन रखने के लिए JSON टेक्स्ट कॉपी करें या पेस्ट करें।",
  "Copy to Clipboard": "क्लिपबोर्ड पर कॉपी करें",
  "Cryptographic Password Generator": "पासवर्ड जनरेटर",
  "Dark / Light Theme": "डार्क / लाइट थीम",
  "Dashboard": "डैशबोर्ड",
  "Download .ygvault secure backup file": "सुरक्षित बैकअप फ़ाइल (.ygvault) डाउनलोड करें",
  "Drive / Storage": "ड्राइव / स्टोरेज",
  "Edit": "संपादित करें",
  "Edit / Load": "संपादित करें / लोड करें",
  "Education": "शिक्षा",
  "Email": "ईमेल",
  "Email / Phone": "ईमेल / फ़ोन",
  "Entertainment": "मनोरंजन",
  "Expiry (MM/YY)": "एक्सपायरी (MM/YY)",
  "Export": "एक्सपोर्ट",
  "Export Backup": "बैकअप एक्सपोर्ट करें",
  "Factory Reset / Wipe": "फ़ैक्टरी रीसेट / सब मिटाएँ",
  "Factory reset cancelled": "फ़ैक्टरी रीसेट रद्द हुआ",
  "Failed to parse or decrypt JSON data.": "JSON डेटा पढ़ा या डिक्रिप्ट नहीं हो सका।",
  "Failed to restore backup file.": "बैकअप फ़ाइल रिस्टोर नहीं हो सकी।",
  "Favorites": "पसंदीदा",
  "For more support,": "ज़्यादा मदद के लिए,",
  "Full Name": "पूरा नाम",
  "Gaming": "गेमिंग",
  "Gen": "बनाएँ",
  "Generator": "जनरेटर",
  "Government": "सरकारी",
  "Identity Info": "पहचान की जानकारी",
  "Identity:": "पहचान:",
  "Import from .ygvault file": ".ygvault फ़ाइल से इम्पोर्ट करें",
  "Invalid JSON backup structure": "बैकअप का JSON ढाँचा गलत है",
  "Invalid backup file format": "बैकअप फ़ाइल का फ़ॉर्मैट गलत है",
  "Length:": "लंबाई:",
  "License Key": "लाइसेंस की",
  "License Keys": "लाइसेंस कीज़",
  "Lock vault on inactivity": "कुछ देर इस्तेमाल न हो तो वॉल्ट लॉक करें",
  "Lowercase (a-z)": "छोटे अक्षर (a-z)",
  "Menu": "मेन्यू",
  "Need Help": "मदद चाहिए",
  "Need Help & FAQ": "मदद और सवाल-जवाब",
  "Network SSID": "नेटवर्क का नाम (SSID)",
  "Never": "कभी नहीं",
  "No data to copy": "कॉपी करने के लिए कुछ नहीं है",
  "No matching vault records found.": "कोई मिलता रिकॉर्ड नहीं मिला।",
  "No records stored yet. Tap + to add.": "अभी कोई रिकॉर्ड नहीं है। जोड़ने के लिए + दबाएँ।",
  "Notification message": "सूचना",
  "Numbers (0-9)": "अंक (0-9)",
  "Offline Text Backup (JSON)": "ऑफ़लाइन टेक्स्ट बैकअप (JSON)",
  "Offline-first local security configurations.": "ऑफ़लाइन-फ़र्स्ट लोकल सुरक्षा सेटिंग्स।",
  "Other": "अन्य",
  "PIN / Master Password": "PIN / मास्टर पासवर्ड",
  "Password": "पासवर्ड",
  "Password copied to clipboard. Cleared in 30s.": "पासवर्ड क्लिपबोर्ड पर कॉपी हुआ। 30 सेकंड में मिट जाएगा।",
  "Password copied. Clipboard 30s me clear.": "पासवर्ड कॉपी हुआ। क्लिपबोर्ड 30 सेकंड में साफ़ हो जाएगा।",
  "Passwords": "पासवर्ड",
  "Payment Card": "पेमेंट कार्ड",
  "Permanently delete all local data": "सारा लोकल डेटा हमेशा के लिए मिटाएँ",
  "Platform / Title (e.g. Gmail)": "प्लेटफ़ॉर्म / नाम (जैसे Gmail)",
  "Privacy Policy": "प्राइवेसी पॉलिसी",
  "Product Name": "प्रोडक्ट का नाम",
  "Purchase Website": "खरीद की वेबसाइट",
  "Q: Does it work offline?": "सवाल: क्या यह ऑफ़लाइन चलता है?",
  "Q: How do I backup my vault?": "सवाल: वॉल्ट का बैकअप कैसे लूँ?",
  "Q: Is my data secure?": "सवाल: क्या मेरा डेटा सुरक्षित है?",
  "Q: What happens if I reset my device?": "सवाल: डिवाइस रीसेट करने पर क्या होगा?",
  "Quick Actions": "त्वरित कार्य",
  "Raw JSON copied to clipboard": "JSON क्लिपबोर्ड पर कॉपी हुआ",
  "Re-enter PIN": "PIN दोबारा डालें",
  "Recent Entries": "हाल की प्रविष्टियाँ",
  "Recently Added": "हाल में जोड़े गए",
  "Recently Updated": "हाल में बदले गए",
  "Record deleted": "रिकॉर्ड मिट गया",
  "Regen": "फिर बनाएँ",
  "Reset": "रीसेट",
  "Restore": "रिस्टोर",
  "Restore Backup": "बैकअप रिस्टोर करें",
  "Ruko ": "रुको ",
  "Save": "सेव करें",
  "Save Encrypted Record": "एन्क्रिप्ट करके सेव करें",
  "Search platform, username, notes...": "प्लेटफ़ॉर्म, यूज़रनेम, नोट खोजें...",
  "Secure Note": "सुरक्षित नोट",
  "Secure Notes": "सुरक्षित नोट्स",
  "Secure Notes / Recovery Codes": "सुरक्षित नोट / रिकवरी कोड",
  "Security Type (WPA2/WPA3)": "सुरक्षा प्रकार (WPA2/WPA3)",
  "Select Entry Type": "प्रविष्टि का प्रकार चुनें",
  "Settings": "सेटिंग्स",
  "Shopping": "शॉपिंग",
  "Social Media": "सोशल मीडिया",
  "Standard Password / Credential": "सामान्य पासवर्ड / क्रेडेंशियल",
  "Switch display appearance": "रंग-रूप बदलें",
  "Symbols (!@#$%)": "चिह्न (!@#$%)",
  "Text box is empty": "टेक्स्ट बॉक्स खाली है",
  "Title is required": "नाम ज़रूरी है",
  "Total Records": "कुल रिकॉर्ड",
  "Total Secured Items": "कुल सुरक्षित आइटम",
  "Unlock": "खोलें",
  "Uppercase (A-Z)": "बड़े अक्षर (A-Z)",
  "Username / Email": "यूज़रनेम / ईमेल",
  "Vault": "वॉल्ट",
  "Vault Menu": "वॉल्ट मेन्यू",
  "Vault Settings": "वॉल्ट सेटिंग्स",
  "Vault locked (inactive)": "वॉल्ट लॉक हो गया (कोई गतिविधि नहीं)",
  "Vault ready (naya PIN se encrypted)": "वॉल्ट तैयार (नए पिन से एन्क्रिप्टेड)",
  "Vault restored successfully": "वॉल्ट रिस्टोर हो गया",
  "Vault saved and restored successfully from text data": "टेक्स्ट डेटा से वॉल्ट सेव और रिस्टोर हो गया",
  "Website URL (https://...)": "वेबसाइट URL (https://...)",
  "Wi-Fi": "वाई-फ़ाई",
  "Wi-Fi Password": "वाई-फ़ाई पासवर्ड",
  "Work": "काम",
  "Write secure note here...": "यहाँ सुरक्षित नोट लिखें...",
  "YugLife Vault": "युगलाइफ़ वॉल्ट",
  "YugLife Vault — Private & Secure": "युगलाइफ़ वॉल्ट — निजी और सुरक्षित",
  "write to": "यहाँ लिखें",
  "🔒 Made by YugLife": "🔒 YugLife द्वारा बनाया गया",
  "🛡️ Vault Locked": "🛡️ वॉल्ट लॉक है",
  "🛡️ Vault PIN banao": "🛡️ वॉल्ट का पिन बनाएँ",
  "🛡️ YugLife Vault": "🛡️ युगलाइफ़ वॉल्ट",
  "Password:": "पासवर्ड:",
  "URL:": "URL:",
  "Username:": "यूज़रनेम:",
  "SSID:": "नेटवर्क:",
  "Card:": "कार्ड:",
  "Key:": "की:",
  "Name:": "नाम:",
  "Notes:": "नोट:",
  "Expiry:": "एक्सपायरी:",
  "CVV:": "CVV:",
  "Product:": "प्रोडक्ट:",
  "Email:": "ईमेल:",
  "Phone:": "फ़ोन:",
  "A: Yes, 100% offline without any internet dependency. All encryption and decryption happens on your device using Web Crypto API standards.": "उ: हाँ, 100% ऑफ़लाइन, इंटरनेट की ज़रूरत नहीं। एन्क्रिप्शन और डिक्रिप्शन सब आपके डिवाइस पर Web Crypto API से होता है।",
  "A: Go to Settings → Export Backup and download your .ygvault file securely. You can restore from it anytime.": "उ: सेटिंग्स → बैकअप एक्सपोर्ट करें पर जाएँ और अपनी .ygvault फ़ाइल डाउनलोड करें। उससे कभी भी रिस्टोर कर सकते हैं।",
  "A: Absolutely. Your vault uses military-grade AES-256-GCM encryption. Data is encrypted locally and never transmitted anywhere.": "उ: बिल्कुल। आपका वॉल्ट AES-256-GCM एन्क्रिप्शन इस्तेमाल करता है। डेटा इसी डिवाइस पर एन्क्रिप्ट होता है और कहीं भेजा नहीं जाता।",
  "A: All local data will be lost unless you have an exported backup (.ygvault file). This is why regular backups are essential.": "उ: अगर आपके पास एक्सपोर्ट किया हुआ बैकअप (.ygvault फ़ाइल) नहीं है तो सारा लोकल डेटा चला जाएगा। इसलिए समय-समय पर बैकअप ज़रूरी है।",
  ", or open Contact Us in YugLife OS (menu → Settings → Contact Us).": ", या YugLife OS में Contact Us खोलें (मेन्यू → सेटिंग्स → Contact Us)।"
};

  var TYPE_HI = { CREDENTIAL: 'क्रेडेंशियल', NOTE: 'नोट', WIFI: 'वाई-फ़ाई', LICENSE: 'लाइसेंस', CARD: 'कार्ड', IDENTITY: 'पहचान' };
  var ATTRS = ['placeholder', 'title', 'aria-label'];

  var LOWER = {};
  for (var k in HI) { if (Object.prototype.hasOwnProperty.call(HI, k)) LOWER[k.toLowerCase()] = HI[k]; }

  function trText(raw) {
    var s = String(raw || '').trim();
    if (!s) return null;
    if (Object.prototype.hasOwnProperty.call(HI, s)) return HI[s];
    if (Object.prototype.hasOwnProperty.call(LOWER, s.toLowerCase())) return LOWER[s.toLowerCase()];
    var m0 = /^Updated: (.+)$/.exec(s);
    if (m0) return 'अपडेट: ' + m0[1];
    var m = /^Add New (CREDENTIAL|NOTE|WIFI|LICENSE|CARD|IDENTITY)$/.exec(s);
    if (m) return 'नया ' + TYPE_HI[m[1]];
    m = /^Edit (CREDENTIAL|NOTE|WIFI|LICENSE|CARD|IDENTITY)$/.exec(s);
    if (m) return TYPE_HI[m[1]] + ' संपादित करें';
    return null;
  }

  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };

  function inUserData(el) {
    var p = el;
    var hops = 0;
    while (p && hops < 6) {
      if (p.classList && (p.classList.contains('vault-card-title') || p.hasAttribute('data-user'))) return true;
      p = p.parentElement; hops++;
    }
    return false;
  }

  function fixTextNode(node) {
    var parent = node.parentElement;
    if (!parent || SKIP_TAGS[parent.tagName]) return;
    if (inUserData(parent)) return;
    var original = node.nodeValue;
    var out = trText(original);
    if (out === null) return;
    var lead = /^\s*/.exec(original)[0];
    var trail = /\s*$/.exec(original)[0];
    var next = lead + out + trail;
    if (next !== original) node.nodeValue = next;
  }

  function fixAttrs(root) {
    var els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title],[aria-label]') : [];
    for (var i = 0; i < els.length; i++) {
      for (var a = 0; a < ATTRS.length; a++) {
        var v = els[i].getAttribute(ATTRS[a]);
        if (!v) continue;
        var out = trText(v);
        if (out !== null && out !== v) els[i].setAttribute(ATTRS[a], out);
      }
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { fixTextNode(root); return; }
    if (root.nodeType !== 1) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var n;
    while ((n = walker.nextNode())) fixTextNode(n);
    fixAttrs(root);
  }

  var queue = [];
  var pending = null;
  function schedule(root) {
    if (root) queue.push(root);
    if (pending) return;
    pending = setTimeout(function () {
      pending = null;
      var roots = queue; queue = [];
      for (var i = 0; i < roots.length; i++) walk(roots[i]);
    }, 60);
  }

  function lang() {
    try { return localStorage.getItem('yuglife_lang') === 'hi'; } catch (e) { return false; }
  }

  function start() {
    if (!lang()) return;
    walk(document.body);
    try {
      var obs = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.type === 'characterData') { fixTextNode(m.target); continue; }
          for (var j = 0; j < m.addedNodes.length; j++) {
            var node = m.addedNodes[j];
            if (node.nodeType === 1 || node.nodeType === 3) schedule(node.nodeType === 1 ? node : node.parentElement);
          }
        }
      });
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    } catch (e) {}
    /* the shell can switch language while a tool is open: follow it */
    /* the old page renders some screens late; keep sweeping until the page settles */
    var sweeps = 0;
    var t = setInterval(function () {
      sweeps++;
      walk(document.body);
      /* keeps running: the old page re-renders lists on every action */
    }, 700);
    window.addEventListener('load', function () { walk(document.body); });
    var was = lang();
    setInterval(function () {
      var now = lang();
      if (now !== was) { was = now; try { location.reload(); } catch (e) {} }
    }, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
