/* YugLife OS: the Privacy page rows about the cloud, in plain short lines.
   The old rows said "Arrives in Phase {n}" - leftover scaffolding from before any of
   this existed. These replace them with what the app actually does now.
   English, Hindi and Marathi are mine; other languages fall back to English rather
   than show stale words. */
(function (w) {
  'use strict';
  var I = w.YLP_I18N;
  if (!I || !I.dict) return;
  var S = {
    "en": {
      ai: "YugMind AI answers",
      aiSub: "General questions go to Google Gemini with the key saved on this device. Anything made on the phone stays on the phone. Messages that look private (OTP, PIN, passwords) are never sent.",
      weather: "Weather and air quality",
      weatherSub: "Needs your location and one internet request."
    },
    "hi": {
      ai: "YugMind AI के जवाब",
      aiSub: "सामान्य सवाल इस डिवाइस पर सेव Gemini चाबी से Google Gemini को जाते हैं। फ़ोन पर बनी बातें फ़ोन पर ही रहती हैं। निजी दिखने वाले संदेश (OTP, पिन, पासवर्ड) कभी नहीं भेजे जाते।",
      weather: "मौसम और हवा की गुणवत्ता",
      weatherSub: "इसके लिए आपकी लोकेशन और एक इंटरनेट अनुरोध चाहिए।"
    },
    "mr": {
      ai: "YugMind AI ची उत्तरे",
      aiSub: "सामान्य प्रश्न या डिव्हाइसवर सेव्ह केलेल्या Gemini चावीने Google Gemini कडे जातात. फोनवर तयार झालेल्या गोष्टी फोनवरच राहतात. खाजगी वाटणारे संदेश (OTP, पिन, पासवर्ड) कधीच पाठवले जात नाहीत.",
      weather: "हवामान आणि हवेची गुणवत्ता",
      weatherSub: "यासाठी तुमचे स्थान आणि एक इंटरनेट विनंती लागते."
    }
  };
  Object.keys(I.dict).forEach(function (lang) {
    var d = I.dict[lang];
    if (!d) return;
    var pick = S[lang] || S.en;
    d["privacy.ai"] = pick.ai;
    d["privacy.aiSub"] = pick.aiSub;
    d["privacy.weather"] = pick.weather;
    d["privacy.weatherSub"] = pick.weatherSub;
  });
})(typeof window !== 'undefined' ? window : globalThis);
