/* Yug Finance Manager: Hindi text layer.
   The OS owns the language choice (YugLife OS setting). This file makes the tool
   follow it: Hindi when the OS is in Hindi, English for every other OS language.
   It never edits the tool's own code; it only sets the tool's language and fills
   the strings the tool itself leaves in English. */
(function () {
  'use strict';

  var OS_KEY = 'ylp_lang';
  var BOOT_LANG = desired();

  function osLang() {
    var v = null;
    try { v = localStorage.getItem(OS_KEY); } catch (e) { v = null; }
    return String(v || 'en').toLowerCase();
  }
  function desired() { return osLang() === 'hi' ? 'hi' : 'en'; }

  /* ---------- English -> Hindi for strings the tool leaves untranslated ---------- */
  var D = {
    /* header, navigation, chrome */
    'Menu': 'मेन्यू',
    'Open menu': 'मेन्यू खोलें',
    'General': 'सामान्य',
    'Other': 'अन्य',
    'Type': 'प्रकार',
    'Status': 'स्थिति',
    'Title': 'शीर्षक',
    'Account': 'खाता',
    'Net': 'शुद्ध',
    'View all →': 'सभी देखें →',
    'TRANSACTIONS FILTERS': 'लेनदेन फ़िल्टर',
    'transactions': 'लेनदेन',
    'monthFilter': 'महीना फ़िल्टर',
    'type': 'प्रकार',
    'Cash': 'नकद',
    'otherExpenses': 'अन्य खर्च',
    'groceryList': 'किराना सूची',
    'totalLitres': 'कुल लीटर',
    'monthlyAmount': 'मासिक राशि',
    'avgRate': 'औसत दर',
    'milkRecords': 'दूध रिकॉर्ड',
    'totalBottles': 'कुल कैन',
    'waterRecords': 'पानी रिकॉर्ड',
    'netSavings': 'शुद्ध बचत',
    'Today': 'आज',
    'This Week': 'इस सप्ताह',
    'This Month': 'इस महीने',
    'This Year': 'इस वर्ष',
    'Vegetables': 'सब्जियां',
    'Fruits': 'फल',
    'Meat': 'मीट',
    'Fish': 'मछली',
    'Household': 'घरेलू',
    'Shopping': 'खरीदारी',
    'Pantry items, storage & low stock warnings': 'राशन, भंडारण और कम स्टॉक चेतावनी',
    'Net worth & asset target milestone tracking': 'कुल संपत्ति और परिसंपत्ति लक्ष्य ट्रैकिंग',
    'Monthly category spending limits & alerts': 'महीने की श्रेणीवार खर्च सीमा और चेतावनी',
    'Scheduled bills, salary & subscription automation': 'तय बिल, वेतन और सदस्यता स्वचालन',
    'Theme, audio synthesizer, PIN lock & JSON backups': 'थीम, ध्वनि, पिन लॉक और JSON बैकअप',
    'Goals': 'लक्ष्य',
    'Budget': 'बजट',
    'Recurring': 'आवर्ती',
    'Inventory': 'इन्वेंटरी',
    'Lend': 'उधार',
    'Borrow': 'कर्ज',
    'Invest': 'निवेश',
    'ON': 'चालू',
    'OFF': 'बंद',
    'BACKUP': 'बैकअप',
    'RESTORE': 'रिस्टोर',
    'Export or import your full database as offline JSON': 'अपना पूरा डेटाबेस ऑफ़लाइन JSON के रूप में निर्यात या आयात करें',
    'Raw LocalStorage JSON': 'कच्चा स्थानीय स्टोरेज JSON',
    'Copy JSON': 'JSON कॉपी करें',
    'Button': 'बटन',
    'Save': 'सहेजें',
    'Delete': 'हटाएं',
    'Tab': 'टैब',
    'Success': 'सफलता',
    'Error': 'त्रुटि',
    'Pin': 'पिन',
    'passcode': 'पासकोड',
    'FILTERS': 'फ़िल्टर',
    'addStockItem': 'स्टॉक आइटम जोड़ें',
    'noInventoryItems': 'कोई इन्वेंटरी वस्तु नहीं',
    'noGoalsYet': 'अभी कोई लक्ष्य नहीं',
    'addBudget': 'बजट जोड़ें',
    'totalBudget': 'कुल बजट',
    'spentAmount': 'खर्च हुई राशि',
    'addRecurring': 'आवर्ती प्रविष्टि जोड़ें',
    'Item': 'वस्तु',
    'Amount': 'राशि',
    'Total Amount': 'कुल राशि',
    'Current': 'चालू',
    'Active': 'सक्रिय',
    'Activity': 'गतिविधि',
    'Enable': 'चालू करें',
    'NEW': 'नया',
    'Overdue': 'विलंबित',
    'Unknown': 'अज्ञात',
    'Unidentified': 'अज्ञात',
    'English': 'अंग्रेज़ी',
    'Enter': 'दर्ज करें',
    'Capture': 'कैप्चर',
    'Wallet': 'वॉलेट',
    'Savings': 'बचत',
    'Portfolio': 'पोर्टफोलियो',
    'Pantry': 'राशन',
    'Grocery Item': 'किराना वस्तु',
    'Medicine': 'दवा',
    'Bills': 'बिल',
    'Food': 'भोजन',
    'Fuel': 'ईंधन',
    'Hide Balances': 'शेष छिपाएं',
    'Modules & Tools': 'मॉड्यूल और उपकरण',
    'Household Total': 'घरेलू कुल',
    'Modules & Tools ': 'मॉड्यूल और उपकरण ',
    'Close loan': 'ऋण बंद करें',
    'Active Debt': 'सक्रिय कर्ज',
    'Recurring Schedule': 'आवर्ती शेड्यूल',
    'Prev Month': 'पिछला महीना',
    'Month': 'महीना',
    'Print': 'प्रिंट',
    'Print report': 'रिपोर्ट प्रिंट करें',
    'Process Due': 'देय प्रोसेस करें',
    'Due Now': 'अभी देय',
    'Custom': 'कस्टम',
    'Custom Target': 'कस्टम लक्ष्य',
    'Savings Target': 'बचत लक्ष्य',
    'Emergency Fund': 'आपातकालीन कोष',
    'Vacation / Travel': 'छुट्टी / यात्रा',
    'Vehicle / Car': 'वाहन / कार',
    'House / Property': 'मकान / संपत्ति',
    'Gold': 'सोना',
    'Silver': 'चांदी',
    'Stock Market': 'शेयर बाज़ार',
    'Mutual Fund': 'म्यूचुअल फंड',
    'Fixed Deposit (FD)': 'सावधि जमा (FD)',
    'Investment Portfolio': 'निवेश पोर्टफोलियो',
    'Net Worth Milestone': 'कुल संपत्ति पड़ाव',
    'Current Valuation (₹)': 'वर्तमान मूल्यांकन (₹)',
    'Update Value': 'मूल्य अपडेट करें',
    'Edit Value': 'मूल्य संपादित करें',
    'Target: ': 'लक्ष्य: ',
    'Target Date': 'लक्ष्य तिथि',
    'Start Date': 'प्रारंभ तिथि',
    'End Date': 'समाप्ति तिथि',
    'Expiry Date': 'एक्सपायरी तिथि',
    'Goal Category': 'लक्ष्य श्रेणी',
    'Goal Title': 'लक्ष्य शीर्षक',
    'Monthly Limit (₹)': 'मासिक सीमा (₹)',
    'Item Description': 'वस्तु विवरण',
    'Shop/Store': 'दुकान',
    'Supplier/Brand': 'आपूर्तिकर्ता / ब्रांड',
    'Vendor/Dairy': 'विक्रेता / डेयरी',
    'Low Stock Only': 'केवल कम स्टॉक',
    'Min Stock Alert': 'न्यूनतम स्टॉक चेतावनी',
    'Quantity (Litres)': 'मात्रा (लीटर)',
    'Quantity (Cans/Jars)': 'मात्रा (कैन/जार)',
    'Rate per Litre (₹)': 'प्रति लीटर दर (₹)',
    'Rate per Can (₹)': 'प्रति कैन दर (₹)',
    'Total Price (₹)': 'कुल मूल्य (₹)',
    'Payment Account': 'भुगतान खाता',
    'Paid (Deduct Now)': 'भुगतान (अभी घटाएं)',
    'Unpaid (Log only)': 'अदत्त (केवल दर्ज करें)',
    'Inflow (+)': 'आवक (+)',
    'Outflow (-)': 'जावक (-)',
    'Income vs Expense': 'आय बनाम व्यय',
    'Account Activity Breakdown': 'खाता गतिविधि विवरण',
    'Top Expense Categories': 'सर्वाधिक खर्च श्रेणियां',
    'All Accounts': 'सभी खाते',
    'All Categories': 'सभी श्रेणियां',
    'All Types': 'सभी प्रकार',
    'Add Expense': 'खर्च जोड़ें',
    'Add Household Expense': 'घरेलू खर्च जोड़ें',
    'Confirm PIN': 'पिन की पुष्टि करें',
    'Confirm Repayment': 'भुगतान की पुष्टि करें',
    'Confirm Withdrawal': 'निकासी की पुष्टि करें',
    'Save PIN': 'पिन सहेजें',
    'Save Repayment': 'भुगतान सहेजें',
    'New 4-Digit PIN': 'नया 4-अंकीय पिन',
    'Set New 4-Digit PIN': 'नया 4-अंकीय पिन सेट करें',
    'No PIN configured': 'कोई पिन सेट नहीं है',
    'PIN must be exactly 4 digits!': 'पिन ठीक 4 अंकों का होना चाहिए!',
    'Passcode removed.': 'पासकोड हटा दिया गया।',
    'Repayment Amount (₹)': 'भुगतान राशि (₹)',
    'Application Recovery': 'एप्लिकेशन रिकवरी',
    'Offline Recovery Question': 'ऑफ़लाइन रिकवरी प्रश्न',
    'Recovery Answer': 'रिकवरी उत्तर',
    'Answer for PIN recovery': 'पिन रिकवरी के लिए उत्तर',
    'Reload Application': 'एप्लिकेशन फिर से लोड करें',
    'Reset Corrupted Local Data': 'खराब स्थानीय डेटा रीसेट करें',
    'Copy diagnostic info': 'डायग्नोस्टिक जानकारी कॉपी करें',
    'Export CSV': 'CSV निर्यात करें',
    'Export JSON File': 'JSON फ़ाइल निर्यात करें',
    'Import JSON File': 'JSON फ़ाइल आयात करें',
    'Save & Apply JSON': 'सहेजें और लागू करें',
    'Toggle': 'बदलें',
    'Toggle theme': 'थीम बदलें',
    'Volume': 'ध्वनि स्तर',
    'Appearance & Language': 'रूप और भाषा',
    'Interactive Sound Test': 'ध्वनि परीक्षण',
    'Sound Effects (Web Audio API)': 'ध्वनि प्रभाव (वेब ऑडियो)',
    'Search description...': 'विवरण खोजें...',
    'Search items or categories...': 'वस्तु या श्रेणी खोजें...',
    'Search transactions, groceries, inventory, loans...': 'लेनदेन, किराना, इन्वेंटरी, ऋण खोजें...',
    'Type anything to search all your offline records.': 'अपने सभी ऑफ़लाइन रिकॉर्ड खोजने के लिए कुछ भी लिखें।',
    'Select what you would like to log': 'चुनें कि आप क्या दर्ज करना चाहते हैं',
    'No account records for this period.': 'इस अवधि के लिए कोई खाता रिकॉर्ड नहीं।',
    'No budgets configured for this month.': 'इस महीने के लिए कोई बजट सेट नहीं है।',
    'No expenses in this period.': 'इस अवधि में कोई खर्च नहीं।',
    'No grocery items recorded for this month.': 'इस महीने कोई किराना वस्तु दर्ज नहीं।',
    'No household expenses logged for this filter.': 'इस फ़िल्टर के लिए कोई घरेलू खर्च दर्ज नहीं।',
    'No milk records logged for this month.': 'इस महीने कोई दूध रिकॉर्ड दर्ज नहीं।',
    'No recurring schedules added.': 'कोई आवर्ती शेड्यूल नहीं जोड़ा गया।',
    'No transactions found for current filter.': 'वर्तमान फ़िल्टर के लिए कोई लेनदेन नहीं मिला।',
    'No water deliveries recorded for this month.': 'इस महीने कोई पानी डिलीवरी दर्ज नहीं।',
    'Permanently wipe all offline transactions, accounts, and data': 'सभी ऑफ़लाइन लेनदेन, खाते और डेटा हमेशा के लिए मिटाएं',
    'Automatically add transaction when app opens on or after due date': 'देय तिथि पर या उसके बाद ऐप खुलने पर लेनदेन स्वतः जोड़ें',
    'Enable or disable optional modules as per your workflow': 'अपने काम के अनुसार वैकल्पिक मॉड्यूल चालू या बंद करें',
    'Module Visibility & Features': 'मॉड्यूल दृश्यता और सुविधाएं',
    'Access household inventory, milestones, budgets, and application settings': 'घरेलू इन्वेंटरी, लक्ष्य, बजट और एप्लिकेशन सेटिंग्स खोलें',
    'Preferences, audio synthesizer, PIN security, and offline JSON backups': 'प्राथमिकताएं, ध्वनि, पिन सुरक्षा और ऑफ़लाइन JSON बैकअप',
    'Manage bank accounts, wallets, and cash reserves': 'बैंक खाते, वॉलेट और नकदी प्रबंधित करें',
    'Set monthly category spending limits & prevent overspending': 'महीने की श्रेणीवार खर्च सीमा तय करें और अधिक खर्च रोकें',
    'Track milestones for Net Worth, Savings, Travel, and Assets': 'कुल संपत्ति, बचत, यात्रा और संपत्तियों के लक्ष्य ट्रैक करें',
    'Offline scheduled recurring incomes, bills, EMIs & subscriptions': 'ऑफ़लाइन तय आवर्ती आय, बिल, ईएमआई और सदस्यताएं',
    'Household stock tracking & low-stock alerts': 'घरेलू स्टॉक ट्रैकिंग और कम स्टॉक चेतावनी',
    'Drinking water delivery & jars': 'पीने के पानी की डिलीवरी और जार',
    'Calculated milk logs': 'दूध का हिसाब',
    'Financial Record-Keeping Notice': 'वित्तीय रिकॉर्ड रखने की सूचना',
    'Core Architectural Pillars:': 'मुख्य संरचना स्तंभ:',
    'Glass Prism UI:': 'ग्लास प्रिज़्म इंटरफ़ेस:',
    '1. Data Storage:': '1. डेटा संग्रहण:',
    '2. No Cloud or Servers:': '2. कोई क्लाउड या सर्वर नहीं:',
    '3. Backups:': '3. बैकअप:',
    '4. Clearing Data:': '4. डेटा मिटाना:',
    'Zero Double Counting:': 'दोहरी गिनती शून्य:',
    'Local Storage:': 'स्थानीय स्टोरेज:',
    '100% Offline • LocalStorage': '100% ऑफ़लाइन • स्थानीय स्टोरेज',
    '100% Offline • Private & Secure': '100% ऑफ़लाइन • निजी और सुरक्षित',
    '100% Offline:': '100% ऑफ़लाइन:',
    '100% offline, zero audio file dependencies': '100% ऑफ़लाइन, किसी ऑडियो फ़ाइल की ज़रूरत नहीं',
    'Offline-First Personal Finance & Household Operating System': 'ऑफ़लाइन-फ़र्स्ट व्यक्तिगत वित्त और घरेलू ऑपरेटिंग सिस्टम',
    'v2.0 • Offline Manager': 'v2.0 • ऑफ़लाइन मैनेजर',
    'Yug Finance Manager 2.0': 'युग फाइनेंस मैनेजर 2.0',
    'Remove passcode lock? Anyone opening this browser can view your finances.': 'पासकोड लॉक हटाएं? जो भी इस ब्राउज़र को खोलेगा, वह आपके वित्त देख सकेगा।',
    'Delete this budget?': 'यह बजट हटाएं?',
    'Delete this inventory item?': 'यह इन्वेंटरी वस्तु हटाएं?',
    'Delete this transaction?': 'यह लेनदेन हटाएं?',
    'What is your favorite teacher\'s name?': 'आपके पसंदीदा शिक्षक का नाम क्या है?',
    'What is your first pet\'s name?': 'आपके पहले पालतू जानवर का नाम क्या है?',
    'What is your mother\'s birthplace?': 'आपकी मां का जन्मस्थान कहां है?',
    /* units */
    'litre': 'लीटर',
    'packet': 'पैकेट',
    'dozen': 'दर्जन',
    /* example placeholders */
    'e.g. Amul, Mother Dairy': 'जैसे: अमूल, मदर डेयरी',
    'e.g. Atta (Flour), Rice, Sugar...': 'जैसे: आटा, चावल, चीनी...',
    'e.g. Bank Loan, Friend, Relative': 'जैसे: बैंक ऋण, मित्र, रिश्तेदार',
    'e.g. Bisleri, Local RO Supply': 'जैसे: बिसलेरी, स्थानीय आरओ',
    'e.g. Cooking Oil, Soap, Toothpaste': 'जैसे: खाने का तेल, साबुन, टूथपेस्ट',
    'e.g. DMart, Kirana': 'जैसे: डीमार्ट, किराना',
    'e.g. Dream House, Emergency Corpus, Europe Trip': 'जैसे: सपनों का घर, आपातकालीन कोष, यूरोप यात्रा',
    'e.g. Food, Utilities, Shopping...': 'जैसे: भोजन, बिल, खरीदारी...',
    'e.g. Grocery, Dining, Fuel, Entertainment': 'जैसे: किराना, भोजन, ईंधन, मनोरंजन',
    'e.g. HDFC Bank, SBI, Paytm Wallet': 'जैसे: एचडीएफसी बैंक, एसबीआई, पेटीएम वॉलेट',
    'e.g. Kitchen Shelf 2': 'जैसे: रसोई शेल्फ 2',
    'e.g. Monthly Salary, House Rent, Netflix': 'जैसे: मासिक वेतन, घर का किराया, नेटफ्लिक्स',
    'e.g. Parag Parikh Flexi Cap, Gold ETF...': 'जैसे: पाराग पारिख फ्लेक्सी कैप, गोल्ड ईटीएफ...',
    'e.g. Potato & Onions, Petrol, Electricity bill...': 'जैसे: आलू और प्याज, पेट्रोल, बिजली बिल...',
    'e.g. Ramesh Sharma': 'जैसे: रमेश शर्मा',
    'e.g. Salary, Rent, Grocery, Coffee...': 'जैसे: वेतन, किराया, किराना, कॉफी...'
  };

  /* sentences that carry a value inside them */
  var P = [
    [/^Borrowed from (.+)$/, function (m) { return m[1] + ' से उधार लिया'; }],
    [/^Lent to (.+)$/, function (m) { return m[1] + ' को उधार दिया'; }],
    [/^Repayment from (.+)$/, function (m) { return m[1] + ' से भुगतान'; }],
    [/^Debt repayment to (.+)$/, function (m) { return m[1] + ' को कर्ज भुगतान'; }],
    [/^Withdraw from (.+)$/, function (m) { return m[1] + ' से निकासी'; }],
    [/^Invested in (.+)$/, function (m) { return m[1] + ' में निवेश'; }],
    [/^Delete account "(.+)"\?$/, function (m) { return 'खाता "' + m[1] + '" हटाएं?'; }],
    [/^Delete (.+)\?$/, function (m) { return m[1] + ' हटाएं?'; }],
    [/^Grocery: (.+) \((.+)\)$/, function (m) { return 'किराना: ' + m[1] + ' (' + m[2] + ')'; }],
    [/^Milk \((.+) L @ (.+)\)$/, function (m) { return 'दूध (' + m[1] + ' लीटर @ ' + m[2] + ')'; }],
    [/^Water Cans \((.+)\)$/, function (m) { return 'पानी कैन (' + m[1] + ')'; }],
    [/^(.+) \(Recurring\)$/, function (m) { return m[1] + ' (आवर्ती)'; }],
    [/^Date: (.+)$/, function (m) { return 'तिथि: ' + m[1]; }],
    [/^• Due by (.+)$/, function (m) { return '• देय तिथि ' + m[1]; }],
    [/^• Shelf: (.+)$/, function (m) { return '• शेल्फ: ' + m[1]; }],
    [/^(.+) in stock • Shelf: (.+)$/, function (m) { return m[1] + ' उपलब्ध • शेल्फ: ' + m[2]; }],
    [/^• Status: (.+)$/, function (m) { return '• स्थिति: ' + m[1]; }],
    [/^(.+) days left$/, function (m) { return m[1] + ' दिन शेष'; }],
    [/^(.+) left$/, function (m) { return m[1] + ' शेष'; }],
    [/^Successfully processed and added (.+) due transaction\(s\)!$/, function (m) { return m[1] + ' देय लेनदेन सफलतापूर्वक जोड़े गए!'; }],
    [/^Total Lent \(Outstanding\): (.+)$/, function (m) { return 'कुल दिया उधार (बकाया): ' + m[1]; }],
    [/^Total Debt \/ Liabilities: (.+)$/, function (m) { return 'कुल कर्ज / देनदारी: ' + m[1]; }],
    [/^Total Portfolio Valuation: (.+)$/, function (m) { return 'कुल पोर्टफोलियो मूल्यांकन: ' + m[1]; }],
    [/^Monthly Grocery Spend: (.+)$/, function (m) { return 'मासिक किराना खर्च: ' + m[1]; }],
    [/^Total: (.+)$/, function (m) { return 'कुल: ' + m[1]; }],
    [/^(.+) Cans$/, function (m) { return m[1] + ' कैन'; }]
  ];

  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

  function translate(text) {
    var key = text.trim();
    if (!key) return null;
    /* text that is already Hindi is never touched */
    if (/[\u0900-\u097F]/.test(key)) return null;
    if (Object.prototype.hasOwnProperty.call(D, key)) return D[key];
    for (var i = 0; i < P.length; i++) {
      var m = key.match(P[i][0]);
      if (m) return P[i][1](m);
    }
    return null;
  }

  var busy = false;

  function translateNode(node) {
    var raw = node.nodeValue;
    var out = translate(raw);
    if (out === null) return;
    var lead = raw.match(/^\s*/)[0];
    var trail = raw.match(/\s*$/)[0];
    var next = lead + out + trail;
    if (next !== raw) {
      busy = true;
      node.nodeValue = next;
      busy = false;
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { translateNode(root); return; }
    if (root.nodeType !== 1) return;
    var tag = root.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'CODE') return;
    for (var a = 0; a < ATTRS.length; a++) {
      var v = root.getAttribute && root.getAttribute(ATTRS[a]);
      if (v) {
        var out = translate(v);
        if (out !== null && out !== v) {
          busy = true;
          root.setAttribute(ATTRS[a], out);
          busy = false;
        }
      }
    }
    var kids = root.childNodes;
    for (var i = 0; i < kids.length; i++) walk(kids[i]);
  }

  /* ---------- follow the OS language ---------- */
  function langButton() {
    var list = document.querySelectorAll('button');
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if ((b.getAttribute('title') || '') === 'Language') return b;
      var t = (b.textContent || '').trim();
      if (/^Switch to (हिंदी|English)$/.test(t)) return b;
    }
    return null;
  }

  function toolLang() {
    var b = langButton();
    if (!b) return null;
    var t = (b.textContent || '').trim().toUpperCase();
    if (t === 'EN' || /^SWITCH TO ENGLISH$/.test(t)) return 'hi';
    if (t === 'HI' || /^SWITCH TO HINDI$/.test(t)) return 'en';
    return null;
  }

  var lastClick = 0;
  function syncLanguage() {
    var want = desired();
    var cur = toolLang();
    if (!cur || cur === want) return;
    var now = Date.now();
    if (now - lastClick < 1500) return;
    var b = langButton();
    if (!b) return;
    lastClick = now;
    try { b.click(); } catch (e) {}
  }

  function hideLanguageControls() {
    var b = langButton();
    if (!b) return;
    if (b.style.display !== 'none') b.style.display = 'none';
    /* the language row in Settings belongs to the OS, not to the tool */
    var row = b.parentElement;
    if (row && row !== document.body && row.style && row.style.display !== 'none' && /Switch to/.test(row.textContent || '')) {
      row.style.display = 'none';
    }
  }

  function pass() {
    if (busy) return;
    syncLanguage();
    hideLanguageControls();
    if (desired() === 'hi') walk(document.body);
  }

  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; pass(); });
  }

  function start() {
    schedule();
    try {
      new MutationObserver(function () { schedule(); }).observe(document.body, {
        childList: true, subtree: true, characterData: true, attributes: true,
        attributeFilter: ATTRS
      });
    } catch (e) {}
  }

  /* the OS announces a language change; reload so the whole tool comes up in it */
  window.addEventListener('message', function (ev) {
    var d = ev && ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'ylp-lang' && d.lang) {
      var next = String(d.lang).toLowerCase() === 'hi' ? 'hi' : 'en';
      if (next !== BOOT_LANG) { try { location.reload(); } catch (e) {} }
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
