(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // server-src/auth.js
  var AR = {
    "Sign in": "دخول",
    "Create account": "حساب جديد",
    "Email or username": "الإيميل أو اسم المستخدم",
    "Password": "كلمة السر",
    "Email": "الإيميل",
    "Username": "اسم المستخدم",
    "Password (8 or more)": "كلمة السر (8 حروف أو أكتر)",
    "Forgot your password?": "نسيت كلمة السر؟",
    "Code from the email": "الكود اللي وصلك",
    "Confirm": "تأكيد",
    "Send the code": "ابعت الكود",
    "New password (8 or more)": "كلمة سر جديدة (8 حروف أو أكتر)",
    "Change password": "غيّر كلمة السر",
    "Back to sign in": "رجوع للدخول",
    "Send it again": "ابعته تاني",
    "We sent a 6-digit code to {0}": "بعتنا كود من 6 أرقام على {0}",
    "Sent": "اتبعت",
    signup_closed: "فتح حسابات جديدة مقفول على السيرفر ده",
    credentials: "البيانات مش صح",
    taken: "الإيميل أو الاسم متسجل قبل كده",
    weak_password: "كلمة السر لازم 8 حروف على الأقل",
    bad_code: "الكود غلط أو انتهى",
    slow_down: "محاولات كتير، استنى ربع ساعة",
    invalid: "راجع الخانات",
    offline: "مفيش اتصال بالسيرفر",
    server: "حصلت مشكلة"
  };
  var EN = {
    signup_closed: "New accounts are turned off on this server",
    credentials: "Wrong name or password",
    taken: "That email or username is already used",
    weak_password: "Use at least 8 characters for the password",
    bad_code: "Wrong or expired code",
    slow_down: "Too many tries. Wait 15 minutes.",
    invalid: "Check the fields",
    offline: "Cannot reach the server",
    server: "Something went wrong"
  };
  function auth(send2) {
    let lang = localStorage.getItem("lang") || "en", mode = "login", email = "";
    const root = document.getElementById("app");
    const t2 = (k, v) => ((lang === "ar" ? AR[k] : EN[k]) || k).replace("{0}", v);
    const el = (tag, props = {}, ...kids) => {
      const e = Object.assign(document.createElement(tag), props);
      e.append(...kids);
      return e;
    };
    const input = (name, label, type = "text", complete = "off") => el("label", { className: "f" }, t2(label), el("input", { className: "in-box", name, type, autocomplete: complete, required: true, autocapitalize: "none", spellcheck: false }));
    const link2 = (label, to) => el("button", { type: "button", className: "btn", textContent: t2(label), onclick: () => {
      mode = to;
      show();
    } });
    function show() {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
      const note = el("p", { className: "note neg" }), go2 = (label) => el("button", { className: "btn primary", textContent: t2(label) });
      const views = {
        login: [input("who", "Email or username", "text", "username"), input("password", "Password", "password", "current-password"), go2("Sign in"), link2("Create account", "register"), link2("Forgot your password?", "forgot")],
        register: [input("email", "Email", "email", "email"), input("username", "Username", "text", "username"), input("password", "Password (8 or more)", "password", "new-password"), go2("Create account"), link2("Back to sign in", "login")],
        verify: [
          el("p", { textContent: t2("We sent a 6-digit code to {0}", email) }),
          input("code", "Code from the email", "text", "one-time-code"),
          go2("Confirm"),
          el("button", { type: "button", className: "btn", textContent: t2("Send it again"), onclick: () => send2("POST", "/resend", { email }).then(() => {
            note.textContent = t2("Sent");
          }, (e) => {
            note.textContent = t2(e.code);
          }) }),
          link2("Back to sign in", "login")
        ],
        forgot: [input("email", "Email", "email", "email"), go2("Send the code"), link2("Back to sign in", "login")],
        reset: [el("p", { textContent: t2("We sent a 6-digit code to {0}", email) }), input("code", "Code from the email", "text", "one-time-code"), input("password", "New password (8 or more)", "password", "new-password"), go2("Change password"), link2("Back to sign in", "login")]
      };
      const form2 = el("form", { className: "card" }, ...views[mode], note);
      form2.onsubmit = async (e) => {
        e.preventDefault();
        const b = Object.fromEntries(new FormData(form2));
        try {
          const path = { login: "/login", register: "/register", verify: "/verify", forgot: "/forgot", reset: "/reset" }[mode];
          const r = await send2("POST", path, mode === "verify" || mode === "reset" ? { ...b, email } : b);
          if (mode === "forgot") {
            email = b.email;
            mode = "reset";
            return show();
          }
          if (r.verify) {
            email = r.verify;
            mode = "verify";
            return show();
          }
          location.reload();
        } catch (err) {
          note.textContent = t2(err.code);
        }
      };
      const other = el("button", { type: "button", className: "pill", textContent: lang === "ar" ? "English" : "العربية", onclick: () => {
        lang = lang === "ar" ? "en" : "ar";
        localStorage.setItem("lang", lang);
        show();
      } });
      root.replaceChildren(el("main", { className: "page" }, el("div", { className: "top" }, el("h1", { className: "grow", textContent: "Masareefy" }), other), form2));
    }
    show();
  }

  // server-src/remote.js
  var cache = {};
  var queue = Promise.resolve();
  async function send(method, path, body) {
    let res;
    try {
      res = await fetch("/api" + path, { method, headers: { "content-type": "application/json" }, body: method === "GET" ? void 0 : JSON.stringify(body || {}) });
    } catch {
      throw Object.assign(new Error("offline"), { code: "offline" });
    }
    const data2 = res.headers.get("content-type")?.startsWith("text/csv") ? await res.text() : await res.json().catch(() => ({ error: "server" }));
    if (!res.ok) throw Object.assign(new Error(data2.error), { code: data2.error });
    return data2;
  }
  var ready = send("GET", "/prefs").then((p) => {
    cache = p;
  }, (e) => e.code === "auth" ? new Promise(() => auth(send)) : Promise.reject(e));
  async function api(method, path, body) {
    await ready;
    await queue;
    try {
      return await send(method, path, body);
    } catch (e) {
      if (e.code === "auth") location.reload();
      throw e;
    }
  }
  var local = {
    prefs: () => cache,
    setPrefs: (patch) => {
      cache = { ...cache, ...patch };
      queue = queue.then(() => send("POST", "/prefs", patch)).catch((e) => console.error(e));
    },
    backup: async () => JSON.stringify(await api("GET", "/backup")),
    restore: async (text) => {
      await api("POST", "/restore", { text });
      cache = await api("GET", "/prefs");
    },
    reset: async () => {
      await api("POST", "/reset");
      cache = await api("GET", "/prefs");
    },
    account: {
      logout: async () => {
        await send("POST", "/logout");
        location.reload();
      },
      share: async (token) => {
        const url = `${location.origin}/pay/${token}`;
        try {
          await navigator.clipboard.writeText(url);
          return true;
        } catch {
          prompt("", url);
          return false;
        }
      }
    }
  };

  // web/ar.js
  var AR2 = {
    "EGP": "جنيه",
    "Add": "إضافة",
    "Nothing here yet": "مفيش حاجة لسه",
    "Delete": "مسح",
    "Edit": "تعديل",
    "Yes": "أيوه",
    "Cancel": "إلغاء",
    "Are you sure?": "متأكد؟",
    "Undo": "تراجع",
    "Saved": "اتحفظ",
    "Deleted": "اتمسح",
    "Back": "رجوع",
    "More": "المزيد",
    "Close": "قفل",
    "Please fill in the fields": "املا الخانات الأول",
    "Enter a valid amount": "اكتب مبلغ صحيح",
    "Enter a valid date": "اكتب تاريخ صحيح",
    "Choose an account": "اختار حساب",
    "You already have an account with this name": "عندك حساب بنفس الاسم",
    "Choose two different accounts": "اختار حسابين مختلفين",
    "Not enough available money": "الفلوس المتاحة مش كفاية",
    "I couldn't find an amount in that": "مش لاقي مبلغ في الكلام ده",
    "This entry belongs to a debt, held money or split. Change it there.": "العملية دي تبع دين أو أمانة أو تقسيمة. عدّلها من هناك.",
    "Part of this was already used, so it cannot be removed": "جزء منها اتصرف فيه، فمينفعش تتمسح",
    "This amount is linked to something else and cannot change here": "المبلغ ده مربوط بحاجة تانية ومينفعش يتغير من هنا",
    "The parts add up to more than the total": "مجموع الأجزاء أكبر من الإجمالي",
    "Add at least one name": "ضيف اسم واحد على الأقل",
    "The payment day must be between 1 and 31": "يوم السداد لازم يكون من 1 لـ 31",
    "Check the certificate interest": "راجع فايدة الشهادة",
    "Check the certificate dates": "راجع تواريخ الشهادة",
    "We couldn't read the file": "معرفناش نقرا الملف",
    "You need at least one account": "لازم يكون عندك حساب واحد على الأقل",
    "Already done": "اتعملت قبل كده",
    '"Other" cannot be deleted': '"أخرى" مينفعش تتمسح',
    "The route in this pack was deleted": "المشوار اللي في الباقة اتمسح",
    "Date": "التاريخ",
    "This account does not have enough. Short by {0} EGP": "الحساب ده مفيهوش كفاية. ناقص {0} جنيه",
    "This passes the card limit by {0} EGP": "كده هتعدي حد البطاقة بـ {0} جنيه",
    "This is more than your available money by {0} EGP": "ده أكتر من المتاح للصرف بـ {0} جنيه",
    "Big expense. Share of your available money: {0}%. Daily amount afterwards {1} EGP": "مصروف كبير. نسبته من المتاح: {0}%. المصروف اليومي بعدها {1} جنيه",
    "Over budget {0} · {1} EGP": "عديت ميزانية {0} · {1} جنيه",
    "{0} budget is at {1}%": "ميزانية {0} وصلت {1}%",
    "Money will run short on {0}": "هتتزنق يوم {0}",
    "Careful": "خلي بالك",
    "Save anyway": "احفظ برضه",
    "New transaction": "عملية جديدة",
    "Description": "الوصف",
    "Amount": "المبلغ",
    "Account": "الحساب",
    "To account": "لحساب",
    "InstaPay fee (added by itself)": "رسوم إنستاباي (بتتضاف لوحدها)",
    "Transfer fee": "رسوم التحويل",
    "Empty: the wallet's own fee": "فاضي: رسوم المحفظة نفسها",
    "Empty: added by itself": "فاضي: بتتضاف لوحدها",
    "Category": "التصنيف",
    "Tags": "الوسوم",
    "Split across categories": "تقسيم على أكتر من تصنيف",
    "Add another category": "ضيف تصنيف كمان",
    "Note": "ملاحظة",
    "Trip": "الرحلة",
    "No trip": "من غير رحلة",
    "Save": "حفظ",
    "This movement belongs to a debt, held money or a split bill. Change it from there.": "الحركة دي تبع دين أو أمانة أو فاتورة متقسمة. عدّلها من هناك.",
    "Add a bank or wallet account first": "ضيف حساب بنك أو محفظة الأول",
    "OK": "تمام",
    "Cash out": "سحب كاش",
    "Choose the wallet": "اختار المحفظة",
    "Choose the bank": "اختار البنك",
    "Search {0} wallets": "دور في {0} محفظة",
    "Search {0} banks": "دور في {0} بنك",
    "New account": "حساب جديد",
    "Bank": "بنك",
    "Wallet": "محفظة",
    "Cash": "كاش",
    "Debit": "ديبت",
    "Credit": "كريديت",
    "Card type": "نوع البطاقة",
    "Choose": "اختار",
    "Name": "الاسم",
    "Amount you owe now": "المبلغ اللي عليك دلوقتي",
    "Current balance": "الرصيد الحالي",
    "Fee to send to the same wallet": "رسوم التحويل لنفس المحفظة",
    "Fee to send to a different wallet": "رسوم التحويل لمحفظة تانية",
    "Cash-out fee (add % for a percentage)": "رسوم السحب (ضيف % لو نسبة)",
    "Credit limit": "حد البطاقة",
    "Payment day of the month": "يوم السداد في الشهر",
    "No": "لأ",
    "Is the card secured by a certificate?": "البطاقة مربوطة بشهادة؟",
    "Certificate amount": "مبلغ الشهادة",
    "Yearly interest %": "الفايدة السنوية %",
    "Start date": "تاريخ البداية",
    "End or break date": "تاريخ الانتهاء أو الكسر",
    "Interest paid": "صرف الفايدة",
    "Monthly": "شهري",
    "Quarterly": "ربع سنوي",
    "Every 6 months": "كل 6 شهور",
    "Yearly": "سنوي",
    "At the end": "في الآخر",
    "First interest date": "أول ميعاد فايدة",
    "Each payout (empty: calculated)": "قيمة الصرفة (فاضي: تتحسب)",
    "Rename": "تغيير الاسم",
    "Delete account": "مسح الحساب",
    "Keep it under the same name": "سيبه بنفس الاسم",
    "Move it to another account": "انقله لحساب تاني",
    "Erase it": "امسحه",
    "What about its history?": "تعمل إيه في الهيستوري بتاعه؟",
    "{0} fees": "رسوم {0}",
    "How often": "كل قد إيه",
    "Next date": "الميعاد الجاي",
    "Certificate interest": "فايدة الشهادة",
    "Record it": "سجّلها",
    "Skip this time": "عدّيها المرة دي",
    "New budget": "ميزانية جديدة",
    "Monthly limit": "الحد الشهري",
    "New savings goal": "هدف ادخار جديد",
    "Target": "المطلوب",
    "Move to goal (negative takes back)": "حوّل للهدف (السالب بيرجّع)",
    "Move": "حوّل",
    "New bill": "فاتورة جديدة",
    "Due date": "ميعاد الدفع",
    "Pay {0}": "ادفع {0}",
    "Pay": "ادفع",
    "New gam'eya": "جمعية جديدة",
    "Monthly payment": "القسط الشهري",
    "Number of months": "عدد الشهور",
    "My turn (month number)": "دوري (رقم الشهر)",
    "First payment date": "تاريخ أول قسط",
    "Payments already made": "أقساط اتدفعت",
    "I already received it": "قبضتها خلاص",
    "Reserve money": "حجز فلوس",
    "Purpose": "الغرض",
    "Spend": "اصرف",
    "Release": "فك الحجز",
    "New split": "تقسيمة جديدة",
    "Bill name": "اسم الفاتورة",
    "Total": "الإجمالي",
    "Split equally?": "بالتساوي؟",
    "Who did you pay for?": "دفعت لمين؟",
    "Their share": "نصيبه",
    "Add another person": "ضيف شخص كمان",
    "New debt": "دين جديد",
    "Person": "الشخص",
    "Who owes": "مين عليه",
    "Owes me": "ليا عنده",
    "I owe": "عليا ليه",
    "You owe {0}": "عليك لـ {0}",
    "{0} owes you": "{0} عليه ليك",
    "Record payment": "سجّل دفعة",
    "Money held for someone": "أمانة عندك",
    "Return money to {0}": "رجّع فلوس {0}",
    "Return": "رجّع",
    "New category": "تصنيف جديد",
    "Under": "تحت",
    "Main category": "تصنيف أساسي",
    "Move its transactions to": "انقل عملياته لـ",
    "New asset": "أصل جديد",
    "Type": "النوع",
    "Quantity (grams or units)": "الكمية (جرام أو وحدة)",
    "Current price per unit": "السعر الحالي للوحدة",
    "When did you buy it?": "اشتريته إمتى؟",
    "Price per unit back then": "سعر الوحدة وقتها",
    "Today's prices": "أسعار النهاردة",
    "Salary": "المرتب",
    "Expected monthly income": "دخل شهري متوقع",
    "Day of the month": "يوم في الشهر",
    "New route": "مشوار جديد",
    "Name (optional)": "الاسم (اختياري)",
    "From": "من",
    "To": "لـ",
    "Fare": "الأجرة",
    "Add a stop": "ضيف محطة",
    "New pack": "باقة جديدة",
    "Route": "المشوار",
    "No route": "من غير مشوار",
    "Including the return": "شامل الرجوع",
    "Item": "البند",
    "Add an expense": "ضيف مصروف",
    "New trip or outing": "رحلة أو خروجة جديدة",
    "Budget (optional)": "الميزانية (اختياري)",
    "Planned item": "بند مخطط",
    "Expense": "مصروف",
    "Income": "دخل",
    "Transfer": "تحويل",
    "Food": "أكل",
    "Groceries": "بقالة",
    "Restaurants": "مطاعم",
    "Coffee": "قهوة",
    "Shopping": "تسوق",
    "Supermarket": "سوبر ماركت",
    "Transport": "مواصلات",
    "Bills": "فواتير",
    "Study": "دراسة",
    "Other": "أخرى",
    "Held money": "أمانة",
    "Debt": "دين",
    "Split bill": "تقسيم فاتورة",
    "Gam'eya": "جمعية",
    "Balance adjustment": "تسوية رصيد",
    "Interest": "فايدة",
    "Gold 24k (gram)": "دهب 24 (جرام)",
    "Gold 21k (gram)": "دهب 21 (جرام)",
    "Gold 18k (gram)": "دهب 18 (جرام)",
    "Gold pound": "جنيه دهب",
    "Silver 999 (gram)": "فضة 999 (جرام)",
    "Silver 925 (gram)": "فضة 925 (جرام)",
    "Silver 800 (gram)": "فضة 800 (جرام)",
    "US dollar": "دولار",
    "Euro": "يورو",
    "Saudi riyal": "ريال سعودي",
    "UAE dirham": "درهم إماراتي",
    "Kuwaiti dinar": "دينار كويتي",
    "British pound": "جنيه إسترليني",
    "Today": "النهاردة",
    "Yesterday": "امبارح",
    "Movement": "حركة",
    "This week": "الأسبوع ده",
    "Since salary day": "من يوم المرتب",
    "Before salary day": "قبل يوم المرتب",
    "Transactions": "العمليات",
    "Swipe right to delete, left to edit": "اسحب يمين للمسح، وشمال للتعديل",
    "Search": "دور",
    "No results": "مفيش نتايج",
    "Your shortcuts": "اختصاراتك",
    "Pick 3. They show on Home in the order you tap them.": "اختار 3. هيظهروا في الرئيسية بترتيب ضغطك.",
    "Save shortcuts": "احفظ الاختصارات",
    "Profile and settings": "البروفايل والإعدادات",
    "Overdue: {0} · {1} EGP": "متأخرة: {0} · {1} جنيه",
    "Over budget: {0} · {1} / {2}": "عديت الميزانية: {0} · {1} / {2}",
    "Close to the limit: {0} · {1} / {2}": "قربت من الحد: {0} · {1} / {2}",
    "Welcome back": "أهلاً بيك",
    "Available to spend": "متاح للصرف",
    "Show": "إظهار",
    "Hide": "إخفاء",
    "Suggested per day": "المقترح في اليوم",
    "{0} days left": "باقي {0} أيام",
    "Total balance": "إجمالي الرصيد",
    "Shortcuts": "اختصارات",
    "Accounts": "الحسابات",
    "All accounts": "كل الحسابات",
    "See all": "عرض الكل",
    "Waiting for your confirmation": "مستني تأكيدك",
    "Quick add, e.g. 120 coffee": "إضافة سريعة، مثلاً 120 قهوة",
    "e.g. 120 coffee": "مثلاً 120 قهوة",
    "Review": "مراجعة",
    "Recent": "آخر العمليات",
    "Tracking": "المتابعة",
    "Plan": "الخطة",
    "App": "التطبيق",
    "Default": "الافتراضي",
    "tap the name to rename it": "اضغط على الاسم لتغييره",
    "Real balance": "الرصيد الحقيقي",
    "Adjust balance": "ظبط الرصيد",
    "Wallet fees": "رسوم المحفظة",
    "Card and certificate": "البطاقة والشهادة",
    "Unused limit": "المتبقي من الحد",
    "Next payment": "السداد الجاي",
    "Linked certificate": "الشهادة المربوطة",
    "Each payout": "قيمة كل صرفة",
    "Next interest": "الفايدة الجاية",
    "Total interest ({0})": "إجمالي الفايدة ({0})",
    "Fees": "الرسوم",
    "next": "الجاي",
    "Reports": "التقارير",
    "Month": "الشهر",
    "Day by day": "يوم بيوم",
    "Spending": "المصروفات",
    "Difference": "الفرق",
    "Compared with last month": "مقارنة بالشهر اللي فات",
    "Average per day": "متوسط اليوم",
    "Biggest expense": "أكبر مصروف",
    "Transfer fees": "رسوم التحويلات",
    "Monthly commitments": "التزامات شهرية",
    "By category": "حسب التصنيف",
    "By tag": "حسب الوسم",
    "By account": "حسب الحساب",
    "Top merchants": "أكتر أماكن",
    "Last 6 months": "آخر 6 شهور",
    "Received": "اتقبضت",
    "Waiting": "مستني",
    "People": "الناس",
    "Split bills": "فواتير متقسمة",
    "Confirm received": "تأكيد الاستلام",
    "Debts": "الديون",
    "Paid": "اتدفع",
    "Money held for others": "أمانات عندك",
    "Budgets this month": "ميزانيات الشهر",
    "Over budget": "عديت الميزانية",
    "Close to the limit": "قربت من الحد",
    "Savings goals": "أهداف الادخار",
    "Monthly bills and installments": "فواتير وأقساط شهرية",
    "Overdue": "متأخرة",
    "Payout": "القبض",
    "Next installment": "القسط الجاي",
    "Reserved": "محجوز",
    "Total shown": "الإجمالي المعروض",
    "Period": "الفترة",
    "This month": "الشهر ده",
    "All time": "كل الوقت",
    "Pay installment": "ادفع القسط",
    "Receive payout": "اقبض الجمعية",
    "Installments paid": "الأقساط المدفوعة",
    "Categories": "التصنيفات",
    "Cannot be deleted": "مينفعش تتمسح",
    "1 subcategory": "تصنيف فرعي واحد",
    "{0} subcategories": "{0} تصنيفات فرعية",
    "No subcategories": "مفيش تصنيفات فرعية",
    "New tag": "وسم جديد",
    "Subcategories": "تصنيفات فرعية",
    "Assets": "الأصول",
    "Net worth (money + assets)": "صافي الثروة (فلوس + أصول)",
    "Assets value": "قيمة الأصول",
    "Today's prices (you enter them)": "أسعار النهاردة (بتدخلها إنت)",
    "Forecast": "توقع الشهر",
    "Calculating…": "بيحسب…",
    "No shortfall in the next 60 days": "مفيش عجز في الـ 60 يوم الجايين",
    "Lowest point": "أقل نقطة",
    "Includes bills, card payments, installments, certificate interest and expected income, minus your average daily spending of {0} EGP.": "شامل الفواتير وسداد البطاقات والأقساط وفايدة الشهادة والدخل المتوقع، ناقص متوسط صرفك اليومي {0} جنيه.",
    "Day": "يوم",
    "What is coming": "اللي جاي",
    "Routes and outings": "المشاوير والرحلات",
    "My routes": "مشاويري",
    "Return trip (reversed)": "رجوع (بالعكس)",
    "Log route": "سجّل المشوار",
    "Ready-made packs": "باقات جاهزة",
    "Log everything": "سجّل الكل",
    "Trips and outings": "الرحلات والخروجات",
    "Trip budget": "ميزانية الرحلة",
    "Still planned": "لسه مخطط",
    "Logged": "اتسجل",
    "Planned": "مخطط",
    "Log it": "سجّله",
    "Add a planned item": "ضيف بند مخطط",
    "Deleting a trip keeps its transactions": "مسح الرحلة بيسيب عملياتها",
    "Replace everything with this backup?": "تستبدل كل البيانات بالنسخة دي؟",
    "Restore": "استرجاع",
    "Restored": "اترجعت",
    "{0} transactions imported": "اتضافت {0} عملية",
    "Reset all data?": "مسح كل البيانات؟",
    "This erases every transaction, account, plan and debt. It cannot be undone.": "ده هيمسح كل العمليات والحسابات والخطط والديون. ومينفعش ترجع فيه.",
    "Export a backup first": "صدّر نسخة احتياطية الأول",
    "Erase everything": "امسح كل حاجة",
    "Check before importing": "راجع قبل الاستيراد",
    "New transactions": "عمليات جديدة",
    "Already recorded (skipped)": "متسجلة قبل كده (اتسابت)",
    "Unreadable lines": "سطور مش مقروءة",
    "skipped": "هتتساب",
    "Import": "استيراد",
    "Import bank statement": "استيراد كشف حساب",
    "Download the statement from your bank as a CSV file, then choose it here.": "نزّل كشف الحساب من البنك بصيغة CSV واختاره هنا.",
    "Statement file (CSV)": "ملف الكشف (CSV)",
    "Choose a file": "اختار ملف",
    "Swap income and expense": "اعكس الدخل والمصروف",
    "These are already inside my current balance (keep it)": "دول محسوبين في رصيدي الحالي (سيبه زي ما هو)",
    "Preview": "معاينة",
    "Data": "البيانات",
    "Bank statement": "كشف حساب البنك",
    "Backup file": "ملف نسخة احتياطية",
    "CSV or JSON": "CSV أو JSON",
    "Bank SMS": "رسايل البنك",
    "Export": "تصدير",
    "Export JSON": "تصدير JSON",
    "Everything, as a backup": "كل حاجة، كنسخة احتياطية",
    "Export CSV": "تصدير CSV",
    "Transactions, for Excel": "العمليات، للإكسل",
    "Reset": "إعادة ضبط",
    "Reset all data": "امسح كل البيانات",
    "Start again from an empty app": "ابدأ من تطبيق فاضي",
    "A shortcut on your iPhone sends bank messages to Masareefy. You set it up once.": "اختصار على الآيفون بيبعت رسايل البنك لمصاريفي. بتظبطه مرة واحدة.",
    "Set up on iPhone": "الإعداد على الآيفون",
    "Open the Shortcuts app, then Automation, then add a new one.": "افتح تطبيق Shortcuts، وبعدين Automation، وضيف واحد جديد.",
    "Choose Message. Set it to messages that contain EGP, and Run Immediately.": "اختار Message، وخليه للرسايل اللي فيها EGP، و Run Immediately.",
    'Add "URL Encode" and give it the Shortcut Input (the message).': 'ضيف "URL Encode" وإديله Shortcut Input (الرسالة).',
    'Add "Open URLs" with: masareefy://sms?text= followed by the encoded text.': 'ضيف "Open URLs" بالعنوان: masareefy://sms?text= وبعده النص المشفّر.',
    "Or paste a message": "أو الزق رسالة",
    "Your name": "اسمك",
    "Settings": "الإعدادات",
    "Profile photo": "صورة البروفايل",
    "Username": "اسم المستخدم",
    "Preferences": "التفضيلات",
    "Language": "اللغة",
    "Dark mode": "الوضع الليلي",
    "Week starts on": "بداية الأسبوع",
    "Saturday": "السبت",
    "Sunday": "الأحد",
    "Monday": "الإثنين",
    "Salary day": "يوم المرتب",
    "Default account": "الحساب الافتراضي",
    "Money and fees": "الفلوس والرسوم",
    "Categories and tags": "التصنيفات والوسوم",
    "Big spend warning": "تنبيه المصروف الكبير",
    "Warn when one expense reaches this % of available": "نبهني لما مصروف واحد يوصل النسبة دي من المتاح %",
    "InstaPay fee": "رسوم إنستاباي",
    "Version": "الإصدار",
    "Your data is stored only on this iPhone. Export a backup now and then.": "بياناتك محفوظة على الآيفون ده بس. صدّر نسخة احتياطية كل فترة.",
    "Rate %": "النسبة %",
    "Minimum": "الحد الأدنى",
    "Maximum": "الحد الأقصى",
    "Check this against your bank’s current tariff.": "راجعها مع تعريفة بنكك الحالية.",
    "Welcome to Masareefy": "أهلاً بيك في مصاريفي",
    "My week starts on": "أسبوعي بيبدأ يوم",
    "My salary arrives on day": "مرتبي بينزل يوم",
    "Start": "ابدأ",
    "Split a bill": "قسّم فاتورة",
    "Add expense": "ضيف مصروف",
    "Add income": "ضيف دخل",
    "Pay a bill": "ادفع فاتورة",
    "Move to a goal": "حوّل لهدف",
    "Log a route": "سجّل مشوار",
    "Home": "الرئيسية",
    "Month forecast": "توقع الشهر",
    "Available": "متاح",
    "Due soon": "مستحق قريب",
    "Savings": "ادخار",
    "Held for others": "للغير",
    "Something went wrong": "حصلت مشكلة",
    "A balance correction can only be removed.": "تصحيح الرصيد ينفع يتمسح بس",
    "Add to goal": "ضيف للهدف",
    "Its balance moves to the other account.": "رصيده هيتنقل للحساب التاني",
    "Its balance of {0} will leave your total.": "رصيده {0} هيتشال من الإجمالي",
    "My share goes under": "نصيبي يتحسب تحت",
    "Take back": "رجّع",
    "This entry is on a deleted account, so it can only be removed.": "المعاملة دي على حساب ممسوح، فينفع تتمسح بس",
    "What your bank shows now": "الرصيد اللي في البنك دلوقتي",
    "{0} days to salary": "فاضل {0} يوم على المرتب",
    'Add "Open URLs" with: {0} followed by the encoded text.': 'ضيف "Open URLs" بالعنوان: {0} وبعده النص المشفّر.',
    "Change password": "غيّر كلمة السر",
    "Current password": "كلمة السر الحالية",
    "Delete my account": "امسح حسابي",
    "Link": "لينك",
    "Link copied": "اللينك اتنسخ",
    "Log out": "تسجيل خروج",
    "Log out other devices": "خرّج الأجهزة التانية",
    "New password (8 or more)": "كلمة سر جديدة (8 حروف أو أكتر)",
    "Postponed to {0}": "اتأجل لـ {0}",
    "Says they paid ({0})": "بيقول إنه دفع ({0})",
    "Sign in": "الدخول",
    "Your data is stored on your own server. Export a backup now and then.": "بياناتك محفوظة على السيرفر بتاعك. صدّر نسخة احتياطية كل فترة."
  };

  // web/ui.js
  var S = null;
  var P = {};
  var nav = [{ name: "home", arg: null }];
  var sheets = [];
  var screens = {};
  var handlers = [];
  var seq = 0;
  var t = (s, ...v) => (P.lang === "ar" ? AR2[s] || s : s).replace(/\{(\d)\}/g, (_, i) => v[i]);
  var esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  var num = (p) => {
    const v = Math.abs(p) / 100;
    return (p < 0 ? "−" : "") + v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  };
  var amt = (p) => P.hidden ? "••••" : `<span class="num">${num(p)}</span>`;
  var egp = (p) => `${amt(p)} ${t("EGP")}`;
  var plain = (p) => p || p === 0 ? String(p / 100) : "";
  var addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
  var PATHS = {
    home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
    chart: "M5 20V10m7 10V4m7 16v-7",
    plus: "M12 5v14M5 12h14",
    people: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 10a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5m2 3.5a7 7 0 0 1 4 6.5",
    plan: "M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1zm-1 5h16M8 3v4m8-4v4",
    dots: "M5 12h.01M12 12h.01M19 12h.01",
    back: "M15 5l-7 7 7 7",
    next: "M9 5l7 7-7 7",
    close: "M6 6l12 12M18 6L6 18",
    edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.500l4 4",
    move: "M7 4v16m0 0l-3-3m3 3l3-3M17 20V4m0 0l-3 3m3-3l3 3",
    route: "M6 19h9a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h9M6 19h.01M18 7h.01",
    gem: "M6 4h12l3 5-9 11L3 9zM3 9h18",
    wallet: "M4 6h15a1 1 0 0 1 1 1v12H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h12M16 13h.01",
    trend: "M3 17l6-6 4 4 8-8m0 0h-6m6 0v6",
    file: "M6 3h8l4 4v14H6zM9 13h6M9 17h6",
    grid: "M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
    sliders: "M4 8h10m4 0h2M4 16h4m4 0h8M16 6v4M10 14v4",
    warn: "M12 4l9 16H3zM12 10v4m0 3h.01",
    check: "M5 13l4 4L19 7",
    mail: "M4 6h16v12H4zM4 7l8 6 8-6"
  };
  var icon = (n, size = 22, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="${PATHS[n]}"/></svg>`;
  var on = (fn) => `data-on="${handlers.push(fn) - 1}"`;
  var swipe = (del2, edit) => `data-swipe="${del2 ? handlers.push(del2) - 1 : ""},${edit ? handlers.push(edit) - 1 : ""}"`;
  var plusBtn = (fn) => `<button class="plus" aria-label="${t("Add")}" ${on(fn)}><span>${icon("plus", 18)}</span></button>`;
  var card = (title, body, action = "") => `<section class="card">${title ? `<div class="top" style="min-height:30px"><h2 class="grow">${title}</h2>${action}</div>` : ""}${body}</section>`;
  var empty = (text = t("Nothing here yet")) => `<p class="note" style="text-align:center;padding:14px 0">${text}</p>`;
  var row = ({ lead = "", title, sub = "", value = "", tap, del: del2, edit, chevron, cls = "" }) => {
    const inner = `<button class="row" ${tap ? on(tap) : ""}>${lead}<span class="grow"><span class="t">${title}</span>${sub ? `<span class="s">${sub}</span>` : ""}</span><span class="v ${cls}">${value}</span>${chevron ? icon("next", 18, "flip muted") : ""}</button>`;
    return del2 || edit ? `<div class="swipe" ${swipe(del2, edit)}><div class="hint del">${t("Delete")}</div><div class="hint edit">${t("Edit")}</div>${inner}</div>` : `<div>${inner}</div>`;
  };
  var list = (rows) => `<div class="list">${rows.join("")}</div>`;
  var btn = (label, fn, cls = "") => `<button class="btn ${cls}" ${on(fn)}>${label}</button>`;
  var kv = (pairs) => list(pairs.filter(Boolean).map(([k, v, sub]) => `<div class="row" style="min-height:40px"><span class="grow t">${k}${sub ? `<span class="s">${sub}</span>` : ""}</span><span class="v">${v}</span></div>`));
  var binds = [];
  var bind = (v, k, rerender) => `data-bind="${binds.push([v, k, rerender]) - 1}"`;
  var field = (v, k, label, { type = "text", hint = "", mode, rerender, id } = {}) => `<label class="f">${label}<input class="in-box" ${id ? `id="${id}"` : ""} type="${type}" ${mode ? `inputmode="${mode}"` : ""} placeholder="${esc(hint)}" value="${esc(v[k] ?? "")}" autocomplete="off" ${bind(v, k, rerender)}></label>`;
  var money = (v, k, label, opts = {}) => field(v, k, label, { mode: "decimal", ...opts });
  var select = (v, k, label, options, rerender) => {
    if (!options.some(([id]) => String(id) === String(v[k]))) v[k] = options[0]?.[0] ?? "";
    return `<label class="f">${label}<select class="in-box" ${bind(v, k, rerender)}>${options.map(([id, n]) => `<option value="${esc(id)}" ${String(id) === String(v[k]) ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
  };
  var chips = (v, k, options, { label = "", rerender = true } = {}) => `<div>${label ? `<div class="sec" style="margin:0 0 6px">${label}</div>` : ""}<div class="chips">${options.map(([id, n]) => `<button class="chip ${String(v[k]) === String(id) ? "on" : ""}" ${on(() => {
    v[k] = id;
    if (rerender) draw();
  })}>${n}</button>`).join("")}</div></div>`;
  var check = (v, k, label) => `<label class="check"><span class="grow">${label}</span><input type="checkbox" ${v[k] ? "checked" : ""} ${bind(v, k)}></label>`;
  function sheet(title, body, init = {}) {
    const s = { title, body, v: init, id: ++seq, fresh: true };
    sheets.push(s);
    draw();
    return s;
  }
  var close = () => {
    sheets.pop();
    draw();
  };
  var closeAll = () => {
    sheets.length = 0;
    draw();
  };
  function popup({ title, body = "", yes = t("Yes"), no = t("Cancel"), danger }) {
    return new Promise((done) => {
      if (document.querySelector(".shade.center")) return done(false);
      const el = document.createElement("div");
      el.className = "shade center";
      el.innerHTML = `<div class="box" role="dialog"><h2>${title}</h2>${body}<div class="${no ? "two" : ""}"><button class="btn primary">${yes}</button>${no ? `<button class="btn">${no}</button>` : ""}</div></div>`;
      const [a, b] = el.querySelectorAll("button");
      const end = (v) => {
        el.remove();
        done(v);
      };
      a.onclick = () => end(true);
      if (b) b.onclick = () => end(false);
      document.body.append(el);
    });
  }
  var sure = () => popup({ title: t("Are you sure?") });
  var timer;
  function toast(text, undo) {
    const box = document.getElementById("toast");
    box.innerHTML = `<div><span>${text}</span>${undo ? `<button>${t("Undo")}</button>` : ""}</div>`;
    if (undo) box.querySelector("button").onclick = () => {
      box.innerHTML = "";
      undo();
    };
    clearTimeout(timer);
    timer = setTimeout(() => {
      box.innerHTML = "";
    }, undo ? 6e3 : 2500);
  }
  var ERRORS = {
    invalid: "Please fill in the fields",
    amount: "Enter a valid amount",
    date: "Enter a valid date",
    account: "Choose an account",
    name_taken: "You already have an account with this name",
    same_account: "Choose two different accounts",
    not_enough: "Not enough available money",
    parse: "I couldn't find an amount in that",
    linked: "This entry belongs to a debt, held money or split. Change it there.",
    linked_used: "Part of this was already used, so it cannot be removed",
    linked_edit: "This amount is linked to something else and cannot change here",
    split_over: "The parts add up to more than the total",
    people: "Add at least one name",
    due_day: "The payment day must be between 1 and 31",
    cert_rate: "Check the certificate interest",
    cert_dates: "Check the certificate dates",
    file: "We couldn't read the file",
    last_account: "You need at least one account",
    done: "Already done",
    keep_other: '"Other" cannot be deleted',
    route_gone: "The route in this pack was deleted"
  };
  var errText = (e) => t(ERRORS[e.code] || "Something went wrong");
  async function load() {
    S = await api("GET", "/state");
    P = local.prefs();
    draw();
  }
  var busy = false;
  async function act(fn, { done, keep } = {}) {
    if (busy) return false;
    busy = true;
    try {
      await fn();
      if (!keep) sheets.pop();
      await load();
      if (done !== "") toast(done || t("Saved"));
      return true;
    } catch (e) {
      console.error(e);
      toast(errText(e));
      return false;
    } finally {
      busy = false;
    }
  }
  var post = (path, body, opts) => act(() => api("POST", path, body), opts);
  var remove = async (path, opts) => {
    if (await sure()) await act(() => api("DELETE", path), { keep: true, done: t("Deleted"), ...opts });
  };
  var setPrefs = (patch) => {
    local.setPrefs(patch);
    P = local.prefs();
    draw();
  };
  function go(name, arg = null) {
    nav.push({ name, arg });
    sheets.length = 0;
    draw();
    window.scrollTo(0, 0);
  }
  function tab(name) {
    nav.length = 0;
    go(name);
  }
  var back = () => {
    nav.pop();
    if (!nav.length) nav.push({ name: "home" });
    sheets.length = 0;
    draw();
    window.scrollTo(0, 0);
  };
  var top = (title, { plus, edit, more: more2 = false } = {}) => `${more2 ? "" : `<div class="top"><button class="round" aria-label="${t("Back")}" ${on(back)}>${icon("back", 22, "flip")}</button><span class="grow"></span>${edit ? `<button class="round" aria-label="${t("Edit")}" ${on(edit)}>${icon("edit", 18)}</button>` : ""}</div>`}
<div class="top"><h1 class="grow">${title}</h1>${plus ? plusBtn(plus) : ""}${more2 ? `<button class="round" aria-label="${t("More")}" ${on(() => go("more"))}>${icon("dots")}</button>` : ""}</div>`;
  var TABS = [["home", "home", "Home"], ["reports", "chart", "Reports"], ["add", "plus", "Add"], ["people", "people", "People"], ["plan", "plan", "Plan"]];
  var openAdd = () => {
  };
  function start(all, add) {
    screens = all;
    openAdd = add;
  }
  function ltr(root) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; n = walk.nextNode(); ) {
      if (n.parentElement.closest("option,textarea")) continue;
      const next = n.nodeValue.replace(/\d{4}-\d{2}-\d{2}|[\d,.]+ \/ [\d,.]+|[−+]\d[\d,.]*/g, "⁦$&⁩");
      if (next !== n.nodeValue) n.nodeValue = next;
    }
  }
  function draw() {
    if (!S) return;
    const root = document.documentElement, app = document.getElementById("app"), layers = document.getElementById("layers");
    root.lang = P.lang === "ar" ? "ar" : "en";
    root.dir = P.lang === "ar" ? "rtl" : "ltr";
    root.classList.toggle("dark", Boolean(P.dark));
    const open = new Set([...app.querySelectorAll("details[open]")].map((d) => d.dataset.key));
    const y = window.scrollY, scrolls = new Map([...layers.querySelectorAll(".sheet")].map((el) => [el.dataset.id, el.scrollTop]));
    handlers = [];
    binds.length = 0;
    const here = nav.at(-1);
    app.innerHTML = `<main class="page">${screens[here.name](here.arg)}</main><nav>${TABS.map(([id, ic, label]) => `<button class="${nav[0].name === id ? "on" : ""}" ${on(() => id === "add" ? openAdd() : tab(id))}><span class="${id === "add" ? "fab" : ""}">${icon(ic, id === "add" ? 26 : 22)}</span>${t(label)}</button>`).join("")}</nav>`;
    for (const d of app.querySelectorAll("details")) d.open = open.has(d.dataset.key);
    layers.innerHTML = sheets.map((s) => `<div class="shade"><div class="sheet ${s.fresh ? "in" : ""}" data-id="${s.id}" role="dialog"><div class="grab"></div><div class="top"><h2 class="grow" style="font-size:20px">${typeof s.title === "function" ? s.title(s.v) : s.title}</h2><button class="round" aria-label="${t("Close")}" ${on(close)}>${icon("close", 20)}</button></div>${s.body(s.v)}</div></div>`).join("");
    for (const s of sheets) s.fresh = false;
    if (P.lang === "ar") {
      ltr(app);
      ltr(layers);
    }
    window.webkit?.messageHandlers?.theme?.postMessage(Boolean(P.dark));
    for (const el of layers.querySelectorAll(".sheet")) el.scrollTop = scrolls.get(el.dataset.id) || 0;
    window.scrollTo(0, y);
  }
  var vv = window.visualViewport;
  var fit = () => document.documentElement.style.setProperty("--kb", Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) + "px");
  vv?.addEventListener("resize", () => {
    fit();
    if (document.activeElement?.matches(".sheet input, .sheet textarea")) document.activeElement.scrollIntoView({ block: "nearest" });
  });
  vv?.addEventListener("scroll", fit);
  var dragged = false;
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-on]");
    if (dragged) {
      dragged = false;
      e.preventDefault();
      return;
    }
    if (el) {
      e.preventDefault();
      handlers[el.dataset.on]?.();
    }
  });
  var read = (el) => {
    const [v, k, rerender] = binds[el.dataset.bind] || [];
    if (!v) return;
    let value = el.type === "checkbox" ? el.checked : el.value;
    if (el.inputMode === "decimal") {
      value = value.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/٫/g, ".");
      if (/^\d+,\d{1,2}$/.test(value)) value = value.replace(",", ".");
    }
    v[k] = value;
    return rerender;
  };
  document.addEventListener("input", (e) => {
    if (e.target.dataset?.bind !== void 0) read(e.target);
  });
  document.addEventListener("change", (e) => {
    if (e.target.dataset?.bind !== void 0 && read(e.target)) draw();
  });
  var drag = null;
  document.addEventListener("touchstart", (e) => {
    dragged = false;
    const box = e.target.closest("[data-swipe]");
    drag = box && { box, row: box.querySelector(".row"), x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, side: null };
  }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (!drag) return;
    const dx = e.touches[0].clientX - drag.x, dy = e.touches[0].clientY - drag.y;
    if (drag.side === null && Math.abs(dx) + Math.abs(dy) > 10) drag.side = Math.abs(dx) > Math.abs(dy);
    if (!drag.side) return;
    const [del2, edit] = drag.box.dataset.swipe.split(",");
    drag.dx = Math.max(edit ? -96 : 0, Math.min(del2 ? 96 : 0, dx));
    drag.row.style.transform = `translateX(${drag.dx}px)`;
    drag.box.querySelector(".del").style.display = drag.dx > 0 ? "flex" : "none";
    drag.box.querySelector(".edit").style.display = drag.dx < 0 ? "flex" : "none";
  }, { passive: true });
  document.addEventListener("touchend", () => {
    if (!drag) return;
    const { box, row: el, dx, side } = drag;
    drag = null;
    if (!side) return;
    dragged = true;
    setTimeout(() => {
      dragged = false;
    }, 350);
    el.style.transform = "";
    for (const h of box.querySelectorAll(".hint")) h.style.display = "none";
    const [del2, edit] = box.dataset.swipe.split(",");
    if (dx > 70 && del2) handlers[del2]();
    else if (dx < -70 && edit) handlers[edit]();
  });

  // web/sheets.js
  var sheets_exports = {};
  __export(sheets_exports, {
    ASSETS: () => ASSETS,
    accName: () => accName,
    accOptions: () => accOptions,
    accountSheet: () => accountSheet,
    assetEdit: () => assetEdit,
    assetSheet: () => assetSheet,
    bankInfo: () => bankInfo,
    bankPicker: () => bankPicker,
    billPay: () => billPay,
    billSheet: () => billSheet,
    budgetSheet: () => budgetSheet,
    cashOutSheet: () => cashOutSheet,
    catName: () => catName,
    catOptions: () => catOptions,
    categorySheet: () => categorySheet,
    closeAll: () => closeAll,
    debtEdit: () => debtEdit,
    debtNew: () => debtNew,
    defaultAccount: () => defaultAccount,
    deleteAccountSheet: () => deleteAccountSheet,
    deleteTx: () => deleteTx,
    editTx: () => editTx,
    empty: () => empty,
    feeSheet: () => feeSheet,
    gameyaEdit: () => gameyaEdit,
    gameyaNew: () => gameyaNew,
    go: () => go,
    goalEdit: () => goalEdit,
    goalNew: () => goalNew,
    heldNew: () => heldNew,
    heldReturn: () => heldReturn,
    list: () => list,
    logo: () => logo,
    packSheet: () => packSheet,
    pendingSheet: () => pendingSheet,
    plannedSheet: () => plannedSheet,
    priceSheet: () => priceSheet,
    renameSheet: () => renameSheet,
    reserveEdit: () => reserveEdit,
    reserveNew: () => reserveNew,
    routeSheet: () => routeSheet,
    salarySheet: () => salarySheet,
    smsSheet: () => smsSheet,
    splitNew: () => splitNew,
    splitReceive: () => splitReceive,
    tagsFor: () => tagsFor,
    tripSheet: () => tripSheet,
    txSheet: () => txSheet
  });

  // web/banks.js
  var BANKS = [["national-bank-of-egypt", "NBE", "البنك الأهلي المصري"], ["banque-misr", "Banque Misr", "بنك مصر"], ["cib", "CIB", ""], ["qnb-egypt", "QNB", ""], ["banque-du-caire", "Banque du Caire", "بنك القاهرة"], ["alexbank", "AlexBank", "بنك الإسكندرية"], ["aaib", "AAIB", "العربي الأفريقي"], ["hsbc-egypt", "HSBC", ""], ["faisal-islamic-bank", "Faisal Islamic", "بنك فيصل"], ["adib-egypt", "ADIB", "أبوظبي الإسلامي"], ["adcb-egypt", "ADCB", "أبوظبي التجاري"], ["fabmisr", "FAB Misr", "أبوظبي الأول"], ["emirates-nbd-egypt", "Emirates NBD", "الإمارات دبي الوطني"], ["mashreq-egypt", "Mashreq", "المشرق"], ["nbk-egypt", "NBK", "الكويت الوطني"], ["abk-egypt", "ABK", "الأهلي الكويتي"], ["al-baraka-bank-egypt", "Al Baraka", "البركة"], ["arab-bank", "Arab Bank", "البنك العربي"], ["arab-international-bank", "AIB", "الاستثمار العربي"], ["attijariwafa-bank-egypt", "Attijariwafa", "التجاري وفا"], ["bank-abc", "Bank ABC", "بنك ABC"], ["credit-agricole-egypt", "Crédit Agricole", "كريدي أجريكول"], ["egbank", "EG Bank", "المصري الخليجي"], ["export-development-bank-of-egypt", "EBank", "تنمية الصادرات"], ["housing-and-development-bank", "HDB", "التعمير والإسكان"], ["saib", "SAIB", ""], ["standard-chartered", "Standard Chartered", "ستاندرد تشارترد"], ["suez-canal-bank", "Suez Canal", "قناة السويس"], ["the-united-bank", "United Bank", "المصرف المتحد"], ["citibank", "Citibank", "سيتي بنك"], ["agricultural-bank-of-egypt", "Agricultural Bank", "البنك الزراعي المصري"], ["egyptian-arab-land-bank", "Arab Land Bank", "العقاري المصري العربي"], ["industrial-development-bank", "IDB", "التنمية الصناعية"], ["midbank", "MIDBANK", "ميد بنك"], ["bank-nxt", "Bank NXT", "بنك نكست"], ["kuwait-finance-house-egypt", "KFH", "بيت التمويل الكويتي"], ["onebank", "onebank", "وان بنك"], ["myfawry", "Fawry", "فوري"], ["telda", "Telda", "تيلدا"], ["klivvr", "Klivvr", "كليفر"], ["yalla", "Yalla", "يلا"], ["payoneer", "Payoneer", "بايونير"], ["paypal", "PayPal", "باي بال"], ["skrill", "Skrill", "سكريل"], ["remitly", "Remitly", ""], ["nexta", "Nexta", "نكستا"], ["nsave", "Nsave", ""]];
  var WALLETS = [["vodafone-cash", "Vodafone Cash", "فودافون كاش"], ["orange-cash", "Orange Cash", "أورنج كاش"], ["e-and-money", "e& money", "اتصالات كاش"], ["we-pay", "WE Pay", "وي باي"], ["ma7fazty", "Ma7fazty", "محفظتي"], ["qnb-wallet", "QNB Wallet", ""], ["banki-wallet", "Banki Wallet", ""], ["floussy", "Floussy", ""], ["cashati", "Cashati", "كاشاتي"], ["aib-wallet", "AIB Wallet", ""], ["gebe", "GEBE", ""], ["audi2pay", "Audi2Pay", ""], ["abk-wallet", "ABK Wallet", ""], ["3altayer", "3altayer", ""], ["scb-e-wallet", "SCB E-Wallet", ""], ["ub-wallet", "UB Wallet", ""], ["e-pocket", "E-Pocket", ""], ["adcb-wallet", "ADCB Wallet", ""], ["agri-wallet", "Agri-Wallet", ""], ["halan", "MNT-Halan", "حالا"], ["opay", "OPay", ""], ["aman", "Aman", "أمان"], ["khazna", "Khazna", "خزنة"], ["contact-pay", "Contact", "كونتكت"], ["money-fellows", "MoneyFellows", "موني فيلوز"], ["valu", "valU", "ڤاليو"], ["souhoola", "Souhoola", "سهولة"], ["neteller", "Neteller", ""], ["moneygram", "MoneyGram", ""], ["worldremit", "WorldRemit", ""], ["apple-pay", "Apple Pay", ""], ["samsung-wallet", "Samsung Wallet", ""], ["axis-pay", "Axis Pay", ""], ["forsa", "Forsa", "فرصة"], ["premium-card", "Premium Card", ""], ["sympl", "Sympl", "سيمبل"], ["tabby", "Tabby", ""], ["tamara", "Tamara", ""]];

  // web/sheets.js
  var DEFAULT_NAMES = { food: "Food", groceries: "Groceries", restaurants: "Restaurants", coffee: "Coffee", shopping: "Shopping", supermarket: "Supermarket", transport: "Transport", bills: "Bills", study: "Study", other: "Other", amana: "Held money", debt: "Debt", split: "Split bill", gameya: "Gam'eya", adjust: "Balance adjustment", transfer: "Transfer", interest: "Interest" };
  var catName = (id) => S.cats.find((c) => c.id === id)?.name || t(DEFAULT_NAMES[id] || "Other");
  var catOptions = () => S.cats.filter((c) => !c.parent).flatMap((c) => [[c.id, catName(c.id)], ...S.cats.filter((s) => s.parent === c.id).map((s) => [s.id, "— " + catName(s.id)])]);
  var accName = (id) => S.accounts.find((a) => a.id === id)?.name || S.closed.find((a) => a.id === id)?.name || "";
  var accOptions = () => S.accounts.map((a) => [a.id, a.name]);
  var defaultAccount = () => S.accounts.find((a) => a.id === Number(P.defaultAccount))?.id ?? S.accounts.find((a) => a.type === "cash")?.id ?? S.accounts[0].id;
  var bankInfo = (id) => [...BANKS, ...WALLETS].find((b) => b[0] === id);
  var logo = (a) => a.bank && bankInfo(a.bank) ? `<img class="logo" src="logos/${a.bank}.png" alt="">` : `<span class="icon">${icon("wallet", 20)}</span>`;
  var TAGS = { food: ["breakfast", "lunch", "coffee", "delivery"], groceries: ["monthly", "household"], restaurants: ["lunch", "dinner", "delivery"], coffee: ["coffee"], shopping: ["clothes", "gift"], supermarket: ["monthly", "household"], transport: ["uni", "uber", "metro", "microbus"], bills: ["internet", "electricity", "mobile"], study: ["books", "university", "printing"], income: ["salary", "bonus", "freelance", "refund"], transfer: ["savings", "top-up", "family", "bills"], cashout: ["atm", "daily", "emergency"], other: [] };
  function tagsFor(key) {
    const own = P.tags?.[key] || [];
    const used = S.txs.filter((x) => x.category === key).flatMap((x) => x.tags ? x.tags.split(",") : []);
    return [.../* @__PURE__ */ new Set([...TAGS[key] || [], ...own, ...used])].filter((x) => !(P.hiddenTags || []).includes(x)).slice(0, 10);
  }
  var todayField = (v, k, label = t("Date")) => field(v, k, label, { type: "date" });
  var runningTrips = () => S.items.filter((i) => i.kind === "trip" && i.start <= S.today && Date.parse(S.today) - Date.parse(i.start) <= 7 * 864e5);
  var WARN = {
    w_overdraft: (w) => t("This account does not have enough. Short by {0} EGP", num(w.value)),
    w_limit: (w) => t("This passes the card limit by {0} EGP", num(w.value)),
    w_available: (w) => t("This is more than your available money by {0} EGP", num(w.value)),
    w_big: (w) => t("Big expense. Share of your available money: {0}%. Daily amount afterwards {1} EGP", w.percent, num(Math.max(0, w.value))),
    w_budget: (w) => t("Over budget {0} · {1} EGP", catName(w.category), num(w.value)),
    w_budget80: (w) => t("{0} budget is at {1}%", catName(w.category), w.percent),
    w_tight: (w) => t("Money will run short on {0}", w.date)
  };
  async function confirmWarnings(body) {
    const warnings = await api("POST", "/check", body);
    if (!warnings.length) return true;
    return popup({ title: t("Careful"), yes: t("Save anyway"), body: warnings.map((w) => `<div class="alert ${w.code === "w_overdraft" || w.code === "w_limit" ? "red" : ""}">${icon("warn", 18)}<span>${WARN[w.code](w)}</span></div>`).join("") });
  }
  function txSheet(preset = {}, old = null) {
    const keepOption = (options, id, name) => !id || options.some((o) => String(o[0]) === String(id)) ? options : [...options, [id, name]];
    const v = old ? { type: old.type, amount: plain(old.amount), account: old.account, to_account: old.to_account, category: old.category, note: old.note, memo: old.memo, date: old.date, tags: old.tags ? old.tags.split(",") : [], fee: old.type === "transfer" ? plain(old.fee) : "", trip: old.trip || "", parts: [] } : { cid: "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), type: "expense", amount: "", account: defaultAccount(), category: "food", note: "", memo: "", date: S.today, tags: [], fee: "", trip: runningTrips()[0]?.id || "", parts: [], ...preset };
    if (v.type === "transfer") v.category = "other";
    sheet(old ? t("Edit") : t("New transaction"), () => {
      const to = S.accounts.find((a) => a.id === Number(v.to_account)), from = S.accounts.find((a) => a.id === Number(v.account));
      const cashOut = v.type === "transfer" && to?.type === "cash";
      const instapay = from?.type === "bank" && to && !["cash", "credit"].includes(to.type);
      const tagKey = v.type === "income" ? "income" : v.type === "transfer" ? cashOut ? "cashout" : "transfer" : v.category;
      const suggest = [.../* @__PURE__ */ new Set([...tagsFor(tagKey), ...v.type === "expense" ? v.parts.flatMap((p) => tagsFor(p.category)) : [], ...v.tags])];
      const trips2 = [...runningTrips(), ...S.items.filter((i) => i.kind === "trip" && i.id === old?.trip && !runningTrips().some((x) => x.id === i.id))];
      return `
    <div class="seg">${[["expense", "Expense"], ["income", "Income"], ["transfer", "Transfer"]].map(([id, n]) => `<button class="btn ${v.type === id ? "on" : ""}" ${on(() => {
        v.type = id;
        v.tags = [];
        v.category = id === "expense" ? "food" : "other";
        draw();
      })}>${t(n)}</button>`).join("")}</div>
    ${field(v, "note", t("Description"))}
    ${money(v, "amount", t("Amount"), { id: "amount" })}
    ${select(v, "account", t("Account"), accOptions(), true)}
    ${v.type === "transfer" ? select(v, "to_account", t("To account"), accOptions().filter(([id]) => id !== Number(v.account)), true) + money(v, "fee", instapay ? t("InstaPay fee (added by itself)") : t("Transfer fee"), { hint: from?.type === "wallet" ? t("Empty: the wallet's own fee") : t("Empty: added by itself") }) : ""}
    ${v.type !== "transfer" ? select(v, "category", t("Category"), keepOption(catOptions(), v.category, catName(v.category)), true) : ""}
    ${suggest.length ? `<div><div class="sec" style="margin:0 0 6px">${t("Tags")}</div><div class="chips">${suggest.map((g) => `<button class="chip ${v.tags.includes(g) ? "on" : ""}" ${on(() => {
        v.tags = v.tags.includes(g) ? v.tags.filter((x) => x !== g) : [...v.tags, g];
        draw();
      })}>${v.tags.includes(g) ? "✓ " : ""}${esc(g)}</button>`).join("")}</div></div>` : ""}
    ${v.type === "expense" && !old ? `<details class="card" data-key="split" ${v.open ? "open" : ""}><summary ${on(() => {
        v.open = !v.open;
        if (v.open && !v.parts.length) v.parts.push({ category: "other", amount: "" });
        draw();
      })} style="font-size:15px">${t("Split across categories")}</summary></details>${v.open ? v.parts.map((p) => `<div class="two">${select(p, "category", t("Category"), catOptions(), true)}${money(p, "amount", t("Amount"))}</div>`).join("") + (v.parts.length < 4 ? btn(t("Add another category"), () => {
        v.parts.push({ category: "other", amount: "" });
        draw();
      }) : "") : ""}` : ""}
    ${field(v, "memo", t("Note"))}
    ${trips2.length && v.type === "expense" ? select(v, "trip", t("Trip"), [...trips2.map((x) => [x.id, x.title]), ["", t("No trip")]]) : ""}
    ${todayField(v, "date")}
    ${btn(t("Save"), () => saveTx(v, old), "primary")}
    ${old ? btn(t("Delete"), async () => {
        if (await deleteTx(old)) close();
      }, "danger") : ""}`;
    }, v);
  }
  async function saveTx(v, old) {
    const body = { ...v, tags: v.tags.join(",") };
    if (v.type !== "transfer") delete body.fee;
    v.parts.forEach((p, i) => {
      body["part" + i] = p.amount;
      body["partCat" + i] = p.category;
    });
    try {
      if (!old && !await confirmWarnings(body)) return;
    } catch (e) {
      return toast(errText(e));
    }
    await act(() => api(old ? "PUT" : "POST", old ? "/txs/" + old.id : "/txs", body));
  }
  var closed = (x) => [x.account, x.to_account].some((id) => id && !S.accounts.some((a) => a.id === id));
  async function deleteTx(x) {
    if (x.linked || x.type === "move" || x.plan || closed(x)) {
      if (!await popup({ title: t("Are you sure?") })) return false;
      return act(() => api("DELETE", "/txs/" + x.id), { keep: true, done: t("Deleted") });
    }
    try {
      await api("DELETE", "/txs/" + x.id);
    } catch (e) {
      toast(errText(e));
      return false;
    }
    await load();
    toast(t("Deleted"), () => act(() => api("POST", "/txs", { ...x, amount: plain(x.amount), fee: plain(x.fee), trip: x.trip || "" }), { keep: true }));
    return true;
  }
  function editTx(x) {
    if (x.type !== "move" && !closed(x)) return txSheet({}, x);
    sheet(t("Edit"), () => `${kv([[esc(x.note || catName(x.category)), egp(x.amount), `${catName(x.category)} · ${esc(accName(x.account))} · ${x.date}`]])}
    <p class="note">${closed(x) ? t("This entry is on a deleted account, so it can only be removed.") : x.category === "adjust" ? t("A balance correction can only be removed.") : t("This movement belongs to a debt, held money or a split bill. Change it from there.")}</p>
    ${btn(t("Delete"), async () => {
      if (await deleteTx(x)) close();
    }, "danger")}`);
  }
  var cashOutSheet = () => {
    const cash = S.accounts.find((a) => a.type === "cash"), from = S.accounts.find((a) => a.type !== "cash" && a.type !== "credit");
    if (!cash || !from) return popup({ title: t("Add a bank or wallet account first"), yes: t("OK"), no: "" });
    txSheet({ type: "transfer", account: from.id, to_account: cash.id, note: t("Cash out") });
  };
  function smsSheet(text) {
    api("POST", "/parse", { sms: true, text }).then((r) => {
      txSheet({ type: r.type, amount: plain(r.amount), note: r.note, category: r.category, memo: text.slice(0, 200), account: S.accounts.find((a) => a.type === "bank")?.id ?? defaultAccount() });
    }).catch((e) => toast(errText(e)));
  }
  function bankPicker(kind2, pick) {
    const all = kind2 === "wallet" ? WALLETS : BANKS;
    const v = { q: "" };
    const rows = () => {
      const fold2 = (s) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي"), q = fold2(v.q.trim());
      return all.filter((b) => !q || fold2(b[1]).includes(q) || fold2(b[2]).includes(q));
    };
    const found = () => rows().map((b) => row({ lead: `<img class="logo" src="logos/${b[0]}.png" alt="" loading="lazy">`, title: esc(b[1]), value: `<span class="muted" style="font-weight:400;font-size:13px">${b[2]}</span>`, tap: () => {
      close();
      pick(b);
    } })).join("");
    sheet(kind2 === "wallet" ? t("Choose the wallet") : t("Choose the bank"), () => `
    <input class="in-box" id="search" placeholder="${kind2 === "wallet" ? t("Search {0} wallets", all.length) : t("Search {0} banks", all.length)}" value="${esc(v.q)}">
    <div class="list" id="found" style="min-height:60vh;justify-content:flex-start">${found()}</div>`, v);
    document.getElementById("layers").oninput = (e) => {
      if (e.target.id !== "search") return;
      v.q = e.target.value;
      document.getElementById("found").innerHTML = found();
    };
  }
  function accountSheet() {
    const v = { type: "bank", card: "debit", name: "", bank: "", opening: "", limit: "", dueDay: "", linked: "no", certAmount: "", certRate: "", certStart: S.today, certEnd: "", certFreq: 1, certFirst: "", certPayout: "", sendFee: "", otherFee: "", cashFee: "", auto: "" };
    const choose2 = () => bankPicker(v.type, (b) => {
      v.bank = b[0];
      if (!v.name || v.name === v.auto) v.name = v.auto = b[1];
      draw();
    });
    sheet(t("New account"), () => `
    ${chips(v, "type", [["bank", t("Bank")], ["wallet", t("Wallet")], ["cash", t("Cash")]])}
    ${v.type === "bank" ? chips(v, "card", [["debit", t("Debit")], ["credit", t("Credit")]], { label: t("Card type") }) : ""}
    ${v.type !== "cash" ? `<div><div class="sec" style="margin:0 0 6px">${v.type === "wallet" ? t("Wallet") : t("Bank")}</div><button class="btn" style="justify-content:flex-start" ${on(choose2)}>${v.bank ? `<img class="logo" style="width:28px;height:28px" src="logos/${v.bank}.png" alt="">${esc(bankInfo(v.bank)[1])}` : t("Choose")}</button></div>` : ""}
    ${field(v, "name", t("Name"))}
    ${money(v, "opening", v.type === "bank" && v.card === "credit" ? t("Amount you owe now") : t("Current balance"), { hint: "0" })}
    ${v.type === "wallet" ? money(v, "sendFee", t("Fee to send to the same wallet")) + money(v, "otherFee", t("Fee to send to a different wallet")) + field(v, "cashFee", t("Cash-out fee (add % for a percentage)")) : ""}
    ${v.type === "bank" && v.card === "credit" ? money(v, "limit", t("Credit limit")) + money(v, "dueDay", t("Payment day of the month")) + chips(v, "linked", [["yes", t("Yes")], ["no", t("No")]], { label: t("Is the card secured by a certificate?") }) + (v.linked === "yes" ? money(v, "certAmount", t("Certificate amount")) + money(v, "certRate", t("Yearly interest %")) + todayField(v, "certStart", t("Start date")) + todayField(v, "certEnd", t("End or break date")) + select(v, "certFreq", t("Interest paid"), [[1, t("Monthly")], [3, t("Quarterly")], [6, t("Every 6 months")], [12, t("Yearly")], [0, t("At the end")]], true) + (Number(v.certFreq) ? todayField(v, "certFirst", t("First interest date")) : "") + money(v, "certPayout", t("Each payout (empty: calculated)")) : "") : ""}
    ${btn(t("Add"), () => post("/accounts", { ...v, name: v.name || (v.type === "cash" ? t("Cash") : ""), card: v.type === "bank" ? v.card : "" }), "primary")}`, v);
  }
  function renameSheet(a) {
    const v = { name: a.name };
    sheet(t("Rename"), () => field(v, "name", t("Name")) + btn(t("Save"), () => post(`/accounts/${a.id}/rename`, v), "primary"), v);
  }
  function deleteAccountSheet(a) {
    const v = { history: "keep", target: "" };
    sheet(t("Delete account"), () => `
    ${chips(v, "history", [["keep", t("Keep it under the same name")], ["move", t("Move it to another account")], ["erase", t("Erase it")]], { label: t("What about its history?") })}
    ${v.history === "move" ? select(v, "target", t("To account"), accOptions().filter(([id]) => id !== a.id)) : ""}
    <p class="note">${v.history === "move" ? t("Its balance moves to the other account.") : t("Its balance of {0} will leave your total.", egp(a.balance))}</p>
    ${btn(t("Delete account"), async () => {
      if ((v.history !== "erase" || await sure()) && await post(`/accounts/${a.id}/remove`, v, { done: t("Deleted") })) back();
    }, "primary")}`, v);
  }
  function feeSheet(a, f) {
    const v = { account: a.id, title: f?.title || t("{0} fees", a.name), amount: plain(f?.amount), freq: f?.freq || 1, start: f?.next || S.today };
    sheet(v.title, () => `${field(v, "title", t("Name"))}${money(v, "amount", t("Amount"))}
    ${chips(v, "freq", [[1, t("Monthly")], [3, t("Quarterly")], [12, t("Yearly")]], { label: t("How often") })}
    ${todayField(v, "start", t("Next date"))}
    ${btn(t("Save"), () => act(async () => {
      await api("POST", "/items/accfee", v);
      if (f) await api("DELETE", "/items/accfee/" + f.id);
    }), "primary")}
    ${f ? btn(t("Delete"), () => remove("/items/accfee/" + f.id, { keep: false }), "danger") : ""}`, v);
  }
  function pendingSheet(p) {
    const v = { amount: plain(p.amount), account: p.account };
    const send2 = (skip) => post("/pending/record", { kind: p.kind, ref: p.ref, date: p.date, ...v, skip: skip ? "1" : "" });
    sheet(p.kind === "interest" ? t("Certificate interest") : esc(p.title), () => `${money(v, "amount", t("Amount"))}
    ${p.kind === "interest" ? select(v, "account", t("Account"), accOptions()) : ""}<p class="note">${p.date}</p>
    ${btn(t("Record it"), () => send2(), "primary")}${btn(t("Skip this time"), () => send2(true))}`, v);
  }
  var del = (kind2, i) => btn(t("Delete"), () => remove(`/items/${kind2}/${i.id}`, { keep: false }), "danger");
  function form(title, v, fields, path, { label = t("Save"), extra = () => "", body = () => v } = {}) {
    sheet(title, () => fields() + btn(label, () => post(path, body()), "primary") + extra(), v);
  }
  var budgetSheet = (b) => {
    const v = { category: b?.category || "food", limit: plain(b?.limit) };
    form(b ? t("Edit") : t("New budget"), v, () => select(v, "category", t("Category"), catOptions()) + money(v, "limit", t("Monthly limit")), "/items/budget", { extra: () => b ? del("budget", b) : "" });
  };
  var goalNew = () => {
    const v = { title: "", target: "" };
    form(t("New savings goal"), v, () => field(v, "title", t("Name")) + money(v, "target", t("Target")), "/items/goal");
  };
  var goalEdit = (g) => {
    const v = { title: g.title, target: plain(g.target) }, m = { amount: "" };
    sheet(esc(g.title), () => `${kv([[t("Saved"), `${egp(g.saved)} / ${egp(g.target)}`]])}
    ${money(m, "amount", t("Amount"))}<div class="two">${btn(t("Add to goal"), () => post(`/items/goal/${g.id}/save`, m), "primary")}${btn(t("Take back"), () => post(`/items/goal/${g.id}/save`, { amount: "-" + m.amount.trim() }))}</div>
    ${field(v, "title", t("Name"))}${money(v, "target", t("Target"))}${btn(t("Save"), () => post(`/items/goal/${g.id}/edit`, v))}${del("goal", g)}`);
  };
  var billSheet = (b) => {
    const v = { title: b?.title || "", amount: plain(b?.amount), due: b?.due || S.today };
    form(b ? t("Edit") : t("New bill"), v, () => field(v, "title", t("Name")) + money(v, "amount", t("Amount")) + todayField(v, "due", t("Due date")), b ? `/items/bill/${b.id}/edit` : "/items/bill", { extra: () => b ? del("bill", b) : "" });
  };
  var billPay = (b) => {
    const v = { account: defaultAccount() };
    form(t("Pay {0}", esc(b.title)), v, () => kv([[esc(b.title), egp(b.amount), b.due]]) + select(v, "account", t("Account"), accOptions()), `/items/bill/${b.id}/pay`, { label: t("Pay"), extra: () => del("bill", b) });
  };
  var gameyaNew = () => {
    const v = { title: "", monthly: "", months: "", turn: "", start: S.today, paid: "", received: false };
    form(t("New gam'eya"), v, () => field(v, "title", t("Name")) + money(v, "monthly", t("Monthly payment")) + money(v, "months", t("Number of months")) + money(v, "turn", t("My turn (month number)")) + todayField(v, "start", t("First payment date")) + money(v, "paid", t("Payments already made"), { hint: "0" }) + check(v, "received", t("I already received it")), "/items/gameya", { label: t("Add"), body: () => ({ ...v, received: v.received ? "on" : "" }) });
  };
  var gameyaEdit = (g) => {
    const v = { title: g.title, monthly: plain(g.monthly) };
    form(t("Edit"), v, () => field(v, "title", t("Name")) + money(v, "monthly", t("Monthly payment")), `/items/gameya/${g.id}/edit`);
  };
  var reserveNew = () => {
    const v = { title: "", amount: "" };
    form(t("Reserve money"), v, () => field(v, "title", t("Purpose")) + money(v, "amount", t("Amount")), "/items/reserve");
  };
  var reserveEdit = (r) => {
    const v = { amount: "", account: defaultAccount() }, m = { amount: "" };
    sheet(esc(r.title), () => `${kv([[esc(r.title), egp(r.remaining)]])}
    ${money(v, "amount", t("Amount"))}${select(v, "account", t("Account"), accOptions())}${btn(t("Spend"), () => post(`/items/reserve/${r.id}/spend`, v), "primary")}
    ${money(m, "amount", t("Amount"))}<div class="two">${btn(t("Add"), () => post(`/items/reserve/${r.id}/add`, m))}${btn(t("Release"), () => post(`/items/reserve/${r.id}/release`, m))}</div>${del("reserve", r)}`);
  };
  var splitReceive = (s, p, index) => {
    const v = { account: S.accounts.some((a) => a.id === s.account) ? s.account : defaultAccount() };
    form(t("Confirm received"), v, () => kv([[esc(p.name), egp(p.share), esc(s.title)]]) + select(v, "account", t("Account"), accOptions()), `/items/split/${s.id}/confirm`, { label: t("Confirm received"), body: () => ({ ...v, index }) });
  };
  function splitNew() {
    const v = { title: "", total: "", account: defaultAccount(), category: "food", equal: "yes", people: [{ name: "", share: "" }] };
    sheet(t("New split"), () => `${field(v, "title", t("Bill name"))}${money(v, "total", t("Total"))}${select(v, "account", t("Account"), accOptions())}${select(v, "category", t("My share goes under"), catOptions())}
    ${chips(v, "equal", [["yes", t("Yes")], ["no", t("No")]], { label: t("Split equally?") })}
    ${v.people.map((p) => v.equal === "no" ? `<div class="two">${field(p, "name", t("Who did you pay for?"))}${money(p, "share", t("Their share"))}</div>` : field(p, "name", t("Who did you pay for?"))).join("")}
    ${btn(t("Add another person"), () => {
      v.people.push({ name: "", share: "" });
      draw();
    })}
    ${btn(t("Save"), () => {
      const b = { ...v, people: "" };
      v.people.forEach((p, i) => {
        b["name" + i] = p.name;
        b["share" + i] = p.share;
      });
      post("/items/split", b);
    }, "primary")}`, v);
  }
  var debtNew = () => {
    const v = { person: "", direction: "owed_to_me", amount: "", due: "" };
    form(t("New debt"), v, () => field(v, "person", t("Person")) + select(v, "direction", t("Who owes"), [["owed_to_me", t("Owes me")], ["i_owe", t("I owe")]]) + money(v, "amount", t("Amount")) + todayField(v, "due", t("Due date")), "/items/debt", { label: t("Add") });
  };
  var debtEdit = (d) => {
    const v = { person: d.person, amount: plain(d.amount), due: d.due }, p = { amount: "", account: defaultAccount() };
    sheet(d.direction === "i_owe" ? t("You owe {0}", esc(d.person)) : t("{0} owes you", esc(d.person)), () => `${kv([[esc(d.person), egp(d.amount - d.paid), d.due || ""]])}
    ${money(p, "amount", t("Amount"))}${select(p, "account", t("Account"), accOptions())}${btn(t("Record payment"), () => post(`/items/debt/${d.id}/pay`, p), "primary")}
    ${field(v, "person", t("Person"))}${money(v, "amount", t("Total"))}${todayField(v, "due", t("Due date"))}${btn(t("Save"), () => post(`/items/debt/${d.id}/edit`, v))}${del("debt", d)}`);
  };
  var heldNew = () => {
    const v = { person: "", amount: "", account: defaultAccount() };
    form(t("Money held for someone"), v, () => field(v, "person", t("Person")) + money(v, "amount", t("Amount")) + select(v, "account", t("Account"), accOptions()), "/items/amana", { label: t("Add") });
  };
  var heldReturn = (h) => {
    const v = { amount: plain(h.remaining), account: defaultAccount() };
    form(t("Return money to {0}", esc(h.person)), v, () => kv([[esc(h.person), egp(h.remaining)]]) + money(v, "amount", t("Amount")) + select(v, "account", t("Account"), accOptions()), `/items/amana/${h.id}/return`, { label: t("Return"), extra: () => del("amana", h) });
  };
  function categorySheet(cat, parent = "") {
    const v = { name: cat ? catName(cat.id) : "", parent, target: "other" };
    sheet(cat ? catName(cat.id) : t("New category"), () => `${field(v, "name", t("Name"))}
    ${cat ? "" : select(v, "parent", t("Under"), [["", t("Main category")], ...S.cats.filter((c) => !c.parent).map((c) => [c.id, catName(c.id)])])}
    ${btn(cat ? t("Rename") : t("Add"), () => post(cat ? `/cats/${cat.id}/rename` : "/cats", v), "primary")}
    ${cat && cat.id !== "other" ? select(v, "target", t("Move its transactions to"), catOptions().filter(([id]) => id !== cat.id && S.cats.find((c) => c.id === id).parent !== cat.id)) + btn(t("Delete"), async () => {
      if (await popup({ title: t("Are you sure?") })) post(`/cats/${cat.id}/delete`, v, { done: t("Deleted") });
    }, "danger") : ""}
    ${cat?.id === "other" ? `<p class="note">${t('"Other" cannot be deleted')}</p>` : ""}`, v);
  }
  var ASSETS = { gold24: "Gold 24k (gram)", gold21: "Gold 21k (gram)", gold18: "Gold 18k (gram)", goldcoin: "Gold pound", silver999: "Silver 999 (gram)", silver925: "Silver 925 (gram)", silver800: "Silver 800 (gram)", USD: "US dollar", EUR: "Euro", SAR: "Saudi riyal", AED: "UAE dirham", KWD: "Kuwaiti dinar", GBP: "British pound", other: "Other" };
  function assetSheet() {
    const v = { type: "gold21", title: "", qty: "", price: "", bought: "", buyPrice: "" };
    form(t("New asset"), v, () => select(v, "type", t("Type"), Object.entries(ASSETS).map(([id, n]) => [id, t(n)]), true) + field(v, "title", t("Name")) + money(v, "qty", t("Quantity (grams or units)")) + (v.type === "other" ? money(v, "price", t("Current price per unit")) : "") + todayField(v, "bought", t("When did you buy it?")) + money(v, "buyPrice", t("Price per unit back then")), "/items/asset", { label: t("Add") });
  }
  function assetEdit(a) {
    const v = { title: a.title, qty: String(a.qty), price: plain(a.price), buyPrice: plain(a.buyPrice) };
    form(t("Edit"), v, () => field(v, "title", t("Name")) + money(v, "qty", t("Quantity (grams or units)")) + (a.type === "other" ? money(v, "price", t("Current price per unit")) : "") + money(v, "buyPrice", t("Price per unit back then")), `/items/asset/${a.id}/edit`, { extra: () => del("asset", a) });
  }
  function priceSheet() {
    const v = Object.fromEntries(Object.keys(ASSETS).map((k) => [k, plain(S.prices[k])]));
    form(t("Today's prices"), v, () => Object.entries(ASSETS).filter(([k]) => k !== "other").map(([k, n]) => money(v, k, t(n))).join(""), "/prices");
  }
  var salarySheet = (i) => {
    const v = { title: i?.title || t("Salary"), amount: plain(i?.amount), day: i?.day || P.salaryDay || "" };
    form(t("Expected monthly income"), v, () => field(v, "title", t("Name")) + money(v, "amount", t("Amount")) + money(v, "day", t("Day of the month")), "/items/salary", { label: i ? t("Save") : t("Add"), extra: () => i ? del("salary", i) : "" });
  };
  function routeSheet() {
    const v = { title: "", from: "", stops: [{ to: "", fare: "" }] };
    sheet(t("New route"), () => `${field(v, "title", t("Name (optional)"))}${field(v, "from", t("From"))}
    ${v.stops.map((s) => `<div class="two">${field(s, "to", t("To"))}${money(s, "fare", t("Fare"))}</div>`).join("")}
    ${v.stops.length < 8 ? btn(t("Add a stop"), () => {
      v.stops.push({ to: "", fare: "" });
      draw();
    }) : ""}
    ${btn(t("Save"), () => {
      const b = { title: v.title, from: v.from };
      v.stops.forEach((s, i) => {
        b["to" + i] = s.to;
        b["fare" + i] = s.fare;
      });
      post("/items/route", b);
    }, "primary")}`, v);
  }
  function packSheet() {
    const v = { title: "", route: "", back: true, lines: [{ name: "", amount: "", category: "food" }] };
    sheet(t("New pack"), () => `${field(v, "title", t("Name"))}
    ${select(v, "route", t("Route"), [["", t("No route")], ...S.items.filter((i) => i.kind === "route").map((r) => [r.id, r.title])], true)}
    ${v.route ? check(v, "back", t("Including the return")) : ""}
    ${v.lines.map((l) => `<div class="two">${field(l, "name", t("Item"))}${money(l, "amount", t("Amount"))}</div>${select(l, "category", t("Category"), catOptions())}`).join("")}
    ${v.lines.length < 6 ? btn(t("Add an expense"), () => {
      v.lines.push({ name: "", amount: "", category: "food" });
      draw();
    }) : ""}
    ${btn(t("Save"), () => {
      const b = { title: v.title, route: v.route, back: v.back ? "on" : "" };
      v.lines.forEach((l, i) => {
        b["name" + i] = l.name;
        b["amount" + i] = l.amount;
        b["cat" + i] = l.category;
      });
      post("/items/pack", b);
    }, "primary")}`, v);
  }
  var tripSheet = () => {
    const v = { title: "", start: S.today, budget: "" };
    form(t("New trip or outing"), v, () => field(v, "title", t("Name")) + todayField(v, "start") + money(v, "budget", t("Budget (optional)")), "/items/trip", { label: t("Add") });
  };
  var plannedSheet = (trip) => {
    const v = { title: "", amount: "", category: "food" };
    form(t("Planned item"), v, () => field(v, "title", t("Item")) + money(v, "amount", t("Amount")) + select(v, "category", t("Category"), catOptions()), `/items/trip/${trip.id}/plan`, { label: t("Add") });
  };

  // web/app.js
  var { catName: catName2, accName: accName2, logo: logo2 } = sheets_exports;
  var items = (k) => S.items.filter((i) => i.kind === k);
  var pct = (a, b) => b ? Math.min(100, Math.round(a * 100 / b)) : 0;
  var bar = (a, b) => `<div class="track"><i class="${a > b ? "over" : a * 100 >= b * 80 ? "near" : ""}" style="width:${pct(a, b)}%"></i></div>`;
  var when = (d) => d === S.today ? t("Today") : d === addDays(S.today, -1) ? t("Yesterday") : d;
  var TX_ICON = { transport: "route", bills: "home", debt: "people", split: "people", amana: "people", gameya: "plan", interest: "gem" };
  function txRow(x) {
    const out = x.type === "expense" || x.type === "move" && x.amount < 0, inn = x.type === "income" || x.type === "move" && x.amount > 0;
    const where = x.type === "transfer" ? `${esc(accName2(x.account))} → ${esc(accName2(x.to_account))}` : esc(accName2(x.account));
    const tags = x.tags ? " · " + x.tags.split(",").map((g) => "#" + esc(g)).join(" ") : "";
    return row({
      lead: `<span class="icon">${icon(x.type === "transfer" ? "move" : x.type === "income" ? "gem" : TX_ICON[x.category] || "dots", 20)}</span>`,
      title: esc(x.note || catName2(x.category)),
      sub: `${x.type === "transfer" ? t("Movement") : catName2(x.category)} · ${where} · ${when(x.date)}${tags}`,
      value: `${out ? "−" : inn ? "+" : ""}${amt(Math.abs(x.amount))}`,
      cls: out ? "neg" : inn ? "pos" : "",
      tap: () => editTx(x),
      del: () => deleteTx(x),
      edit: () => editTx(x)
    });
  }
  var txList = (rows, none) => rows.length ? list(rows.map(txRow)) : empty(none);
  function periods() {
    const day = (/* @__PURE__ */ new Date(S.today + "T00:00:00Z")).getUTCDay(), first = { sat: 6, sun: 0, mon: 1 }[P.weekStart || "sat"];
    const week = addDays(S.today, -((day - first + 7) % 7));
    const [y, m, d] = S.today.split("-").map(Number), pay = Number(P.salaryDay) || 1;
    const salary = new Date(Date.UTC(y, m - (d >= pay ? 1 : 2), pay)).toISOString().slice(0, 10);
    return { week, salary };
  }
  var search = "";
  function results() {
    const q = search.trim().toLowerCase();
    const rows = S.txs.filter((x) => !q || [x.note, x.memo, x.tags, catName2(x.category), accName2(x.account), String(x.amount / 100)].some((v) => String(v || "").toLowerCase().includes(q)));
    const { week, salary } = periods();
    const groups = [[t("Today"), (x) => x.date >= S.today], [t("This week"), (x) => x.date >= week], [t("Since salary day"), (x) => x.date >= salary], [t("Before salary day"), () => true]];
    let left = rows, html = "";
    for (const [name, fits] of groups) {
      const mine = left.filter(fits);
      left = left.filter((x) => !fits(x));
      if (mine.length) html += card(name, list(mine.slice(0, 200).map(txRow)));
    }
    return html || empty(q ? t("No results") : void 0);
  }
  var transactions = () => `${top(t("Transactions"))}<p class="note">${t("Swipe right to delete, left to edit")}</p>
  <input class="in-box" id="q" placeholder="${t("Search")}" value="${esc(search)}"><div id="results" style="display:flex;flex-direction:column;gap:14px">${results()}</div>`;
  document.addEventListener("input", (e) => {
    if (e.target.id !== "q") return;
    search = e.target.value;
    document.getElementById("results").innerHTML = results();
  });
  var SHORTCUTS = {
    transfer: ["Transfer", () => txSheet({ type: "transfer" })],
    cashout: ["Cash out", cashOutSheet],
    split: ["Split a bill", splitNew],
    expense: ["Add expense", () => txSheet()],
    income: ["Add income", () => txSheet({ type: "income", category: "other" })],
    bill: ["Pay a bill", () => tab("plan")],
    goal: ["Move to a goal", () => tab("plan")],
    route: ["Log a route", () => go("trips")],
    debt: ["New debt", debtNew]
  };
  function shortcutSheet() {
    const v = { picked: [...P.shortcuts || ["transfer", "cashout", "split"]] };
    sheet(t("Your shortcuts"), () => `<p class="note">${t("Pick 3. They show on Home in the order you tap them.")}</p>
    <div class="two">${Object.entries(SHORTCUTS).map(([id, [n]]) => {
      const at = v.picked.indexOf(id);
      return `<button class="chip ${at >= 0 ? "on" : ""}" ${on(() => {
        if (at >= 0) v.picked.splice(at, 1);
        else if (v.picked.length < 3) v.picked.push(id);
        draw();
      })}>${at >= 0 ? `${at + 1} · ` : ""}${t(n)}</button>`;
    }).join("")}</div>
    ${btn(t("Save shortcuts"), () => {
      close();
      setPrefs({ shortcuts: v.picked });
    }, "primary")}`, v);
  }
  var quick = { text: "" };
  var review = () => api("POST", "/parse", { text: quick.text }).then((r) => {
    quick.text = "";
    txSheet({ amount: plain(r.amount), note: r.note, category: r.category });
  }).catch((e) => toast(errText(e)));
  var avatar = () => `<button class="avatar" aria-label="${t("Profile and settings")}" ${P.photo ? `style="background-image:url(${P.photo})"` : ""} ${on(() => go("settings"))}>${P.photo ? "" : esc((P.name || "me").slice(0, 2).toUpperCase())}</button>`;
  function alerts() {
    const out = [];
    for (const b of items("bill")) if (b.due < S.today) out.push(["red", t("Overdue: {0} · {1} EGP", esc(b.title), amt(b.amount)), () => billPay(b)]);
    for (const b of items("budget")) {
      if (b.spent > b.limit) out.push(["", t("Over budget: {0} · {1} / {2}", catName2(b.category), amt(b.spent), amt(b.limit)), () => go("budget", b.id)]);
      else if (b.spent * 100 >= b.limit * 80) out.push(["", t("Close to the limit: {0} · {1} / {2}", catName2(b.category), amt(b.spent), amt(b.limit)), () => go("budget", b.id)]);
    }
    return out.map(([cls, text, fn]) => `<button class="alert ${cls}" ${on(fn)}>${icon("warn", 18)}<span>${text}</span></button>`).join("");
  }
  function home() {
    const parts = [["Available", S.available, "#5FD3A8"], ["Due soon", S.due, "#F5B942"], ["Savings", S.savings, "#7DB4F5"], ["Reserved", S.reserved, "#C6A6F2"], ["Held for others", S.amana, "#D5DEDA"]];
    const sum = parts.reduce((n, p) => n + Math.max(0, p[1]), 0);
    return `<div class="top">${avatar()}<div class="grow"><div class="muted" style="font-size:12px">${t("Welcome back")}</div><b style="font-size:16px;color:var(--head)">${esc(P.name || "")}</b></div>
    <button class="round" aria-label="${t("More")}" ${on(() => go("more"))}>${icon("dots")}</button></div>
  <div class="hero"><div class="top" style="min-height:24px"><b class="dim grow" style="font-size:14px">${t("Available to spend")}</b><button class="pill" style="min-height:28px;background:#fff;color:#0B6B50" ${on(() => setPrefs({ hidden: !P.hidden }))}>${P.hidden ? t("Show") : t("Hide")}</button></div>
    <div class="big">${egp(S.available)}</div>
    <div class="dim" style="font-size:13px">${t("Suggested per day")}: ${egp(S.perDay)} · ${S.toSalary ? t("{0} days to salary", S.daysLeft) : t("{0} days left", S.daysLeft)} · ${t("Total balance")}: ${egp(S.total)}</div>
    ${sum ? `<div class="bar">${parts.filter((p) => p[1] > 0).map(([, v, c]) => `<i style="flex:${v};background:${c}"></i>`).join("")}</div>` : ""}
    <div class="legend">${parts.map(([n, v, c]) => `<span><i style="background:${c}"></i>${t(n)} ${amt(v)}</span>`).join("")}</div></div>
  ${card(t("Shortcuts"), `<div class="three">${(P.shortcuts || ["transfer", "cashout", "split"]).map((id) => btn(t(SHORTCUTS[id][0]), SHORTCUTS[id][1])).join("")}</div>`, `<button class="pill" style="min-height:28px" ${on(shortcutSheet)}>${t("Edit")}</button>`)}
  ${card(t("Accounts"), `<div class="strip"><button class="acc on" ${on(() => go("transactions"))}><small>${t("All accounts")}</small><b>${amt(S.total)}</b></button>${S.accounts.map((a) => `<button class="acc" ${on(() => go("account", a.id))}><small>${esc(a.name)}</small><b class="${a.balance < 0 ? "neg" : ""}">${amt(a.balance)}</b></button>`).join("")}</div>`, `<button class="pill" style="min-height:28px" ${on(() => go("accounts"))}>${t("See all")}</button>`)}
  ${alerts()}
  ${S.pending.length ? card(t("Waiting for your confirmation"), list(S.pending.map((p) => row({ lead: `<span class="icon">${icon("gem", 20)}</span>`, title: p.kind === "interest" ? t("Certificate interest") : esc(p.title), sub: `${esc(accName2(p.account))} · ${p.date}`, value: `${p.kind === "interest" ? "+" : "−"}${amt(p.amount)}`, cls: p.kind === "interest" ? "pos" : "neg", tap: () => pendingSheet(p), chevron: true })))) : ""}
  <section class="card" style="gap:12px"><label class="f">${t("Quick add, e.g. 120 coffee")}<input class="in-box" id="quick" placeholder="${t("e.g. 120 coffee")}" value="${esc(quick.text)}" enterkeyhint="done"></label>${btn(t("Review"), review, "primary")}</section>
  ${card(t("Recent"), txList(S.txs.slice(0, 5)), `<button class="pill" style="min-height:28px" ${on(() => go("transactions"))}>${t("See all")}</button>`)}`;
  }
  document.addEventListener("input", (e) => {
    if (e.target.id === "quick") quick.text = e.target.value;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      if (e.target.id === "quick") review();
      e.target.blur?.();
    }
  });
  var link = (ic, label, name) => row({ lead: `<span class="icon" style="width:36px;height:36px">${icon(ic, 18)}</span>`, title: t(label), tap: () => go(name), chevron: true });
  var more = () => `${top(t("More"))}
  <div class="sec">${t("Tracking")}</div>${card("", list([link("move", "Transactions", "transactions"), link("route", "Routes and outings", "trips"), link("wallet", "Accounts", "accounts"), link("trend", "Month forecast", "forecast")]))}
  <div class="sec">${t("Plan")}</div>${card("", list([link("plan", "Plan", "plan"), link("gem", "Assets", "assets")]))}
  <div class="sec">${t("App")}</div>${card("", list([link("file", "Data", "data"), link("mail", "Bank SMS", "sms"), link("grid", "Categories and tags", "categories"), link("sliders", "Settings", "settings")]))}`;
  var kind = (a) => a.type === "credit" ? t("Credit") : a.type === "bank" ? t("Debit") : a.type === "wallet" ? t("Wallet") : t("Cash");
  var accounts = () => `${top(t("Accounts"), { plus: accountSheet })}<p class="note">${t("Swipe right to delete, left to edit")}</p>
  ${S.accounts.map((a) => `<section class="card">${list([row({ lead: logo2(a), title: `${esc(a.name)}${a.id === defaultAccount() ? `<span class="badge">${t("Default")}</span>` : ""}`, sub: kind(a), value: egp(a.balance), cls: a.balance < 0 ? "neg" : "", chevron: true, tap: () => go("account", a.id), del: () => deleteAccountSheet(a), edit: () => renameSheet(a) })])}</section>`).join("")}`;
  var adjust = {};
  function account(id) {
    const a = S.accounts.find((x) => x.id === id);
    if (!a) return accounts();
    const owed = a.type === "credit";
    if (adjust[id]?.for !== a.balance) adjust[id] = { for: a.balance, balance: P.hidden ? "" : plain(owed ? -a.balance : a.balance) };
    const v = adjust[id];
    const fees = items("accfee").filter((f) => f.account === a.id);
    const wf = a.fees || {}, w = a.fv || (a.fv = { sendFee: feeText(wf.send), otherFee: feeText(wf.other), cashFee: feeText(wf.cash) });
    const m = a.meta, c = m?.cert;
    return `${top(`<span style="display:flex;align-items:center;gap:12px">${logo2(a)}<span ${on(() => renameSheet(a))}>${esc(a.name)}</span></span>`)}
  <p class="note">${kind(a)} · ${t("tap the name to rename it")}</p>
  ${card(t("Real balance"), `<div class="big ${a.balance < 0 ? "neg" : ""}">${egp(a.balance)}</div>${money(v, "balance", owed ? t("Amount you owe now") : t("What your bank shows now"))}${btn(t("Adjust balance"), async () => {
      post(`/accounts/${a.id}/adjust`, { balance: owed && v.balance.trim() ? "-" + v.balance.trim().replace(/^-/, "") : v.balance }, { keep: true });
    })}`)}
  ${a.type === "wallet" ? card(t("Wallet fees"), `${money(w, "sendFee", t("Fee to send to the same wallet"))}${money(w, "otherFee", t("Fee to send to a different wallet"))}${field(w, "cashFee", t("Cash-out fee (add % for a percentage)"))}${btn(t("Save"), () => post(`/accounts/${a.id}/fees`, w, { keep: true }), "primary")}`) : ""}
  ${m ? card(t("Card and certificate"), kv([[t("Credit limit"), egp(m.limit)], [t("Unused limit"), egp(m.limit + Math.min(0, a.balance))], [t("Next payment"), m.nextPayment], c && [t("Linked certificate"), `${egp(c.amount)} · ${c.rate}%`], c && [t("Start date"), c.start], c && [t("End or break date"), c.end], c && [t("Each payout"), egp(c.each)], c && [t("Next interest"), c.next || "—"], c && [t("Total interest ({0})", c.count), egp(c.total)]])) : ""}
  ${a.type !== "cash" ? card(t("Fees"), fees.length ? list(fees.map((f) => row({ title: esc(f.title), sub: `${f.freq === 12 ? t("Yearly") : f.freq === 3 ? t("Quarterly") : t("Monthly")} · ${t("next")} ${f.next}`, value: egp(f.amount), chevron: true, tap: () => feeSheet(a, f) }))) : empty(), plusBtn(() => feeSheet(a))) : ""}
  ${card(t("Transactions"), txList(S.txs.filter((x) => x.account === a.id || x.to_account === a.id).slice(0, 20)))}
  ${btn(t("Delete account"), () => deleteAccountSheet(a), "dangerfill")}`;
  }
  var feeText = (v) => typeof v === "string" ? v : v ? plain(v) : "";
  var rep = { month: "" };
  var fold = (key, title, body) => `<details class="card" data-key="${key}"><summary>${title}</summary>${body}</details>`;
  function reports() {
    const month = rep.month || S.today.slice(0, 7);
    const [y, m] = month.split("-").map(Number), prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
    const of = (mo) => S.txs.filter((x) => x.date.startsWith(mo));
    const rows = of(month), spent = rows.filter((x) => x.type === "expense"), sum = (l) => l.reduce((n, x) => n + x.amount, 0);
    const income = sum(rows.filter((x) => x.type === "income")), out = sum(spent), before = sum(of(prev).filter((x) => x.type === "expense"));
    const fees = rows.reduce((n, x) => n + x.fee, 0);
    const days = month === S.today.slice(0, 7) ? Number(S.today.slice(8)) : new Date(Date.UTC(y, m, 0)).getUTCDate();
    const biggest = [...spent].sort((a, b) => b.amount - a.amount)[0];
    const group = (key) => {
      const g = /* @__PURE__ */ new Map();
      for (const x of spent) for (const k of [key(x)].flat()) if (k) g.set(k, (g.get(k) || 0) + x.amount);
      return [...g].sort((a, b) => b[1] - a[1]);
    };
    const bars = (data2) => data2.length ? list(data2.map(([n, v]) => `<div style="padding:8px 0"><div style="display:flex;gap:10px"><span class="grow">${n}</span><b>${egp(v)}</b></div><div class="track"><i style="width:${pct(v, data2[0][1])}%"></i></div></div>`)) : empty();
    const six = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7)).map((mo) => [mo, sum(of(mo).filter((x) => x.type === "expense"))]);
    const commit = items("bill").reduce((n, b) => n + b.amount, 0) + items("gameya").filter((g) => g.paid < g.months).reduce((n, g) => n + g.monthly, 0) + items("accfee").reduce((n, f) => n + Math.round(f.amount / (f.freq || 1)), 0);
    return `${top(t("Reports"), { more: true })}
  <label class="f">${t("Month")}<input class="in-box" type="month" value="${month}" id="month"></label>
  ${fold("days", t("Day by day"), bars(group((x) => x.date).sort((a, b) => b[0].localeCompare(a[0]))))}
  ${card("", kv([[t("Income"), egp(income)], [t("Spending"), egp(out)], [t("Difference"), egp(income - out - fees)], [t("Compared with last month"), before ? `<span class="num">${out > before ? "+" : ""}${Math.round((out - before) * 100 / before)}%</span>` : "—"], [t("Average per day"), egp(Math.round(out / days))], biggest && [t("Biggest expense"), egp(biggest.amount), `${esc(biggest.note || catName2(biggest.category))} · ${biggest.date}`], [t("Transfer fees"), egp(fees)], [t("Monthly commitments"), egp(commit)]]))}
  ${fold("cat", t("By category"), bars(group((x) => catName2(x.category))))}
  ${fold("tag", t("By tag"), bars(group((x) => x.tags ? x.tags.split(",").map((g) => "#" + esc(g)) : [])))}
  ${fold("acc", t("By account"), bars(group((x) => esc(accName2(x.account)))))}
  ${fold("top", t("Top merchants"), bars(group((x) => esc(x.note)).slice(0, 8)))}
  ${fold("six", t("Last 6 months"), bars(six))}`;
  }
  document.addEventListener("change", (e) => {
    if (e.target.id === "month") {
      rep.month = e.target.value;
      draw();
    }
  });
  function people() {
    const splits = items("split"), debts = items("debt"), held = items("amana");
    const status = (p) => p.status === "received" ? t("Received") : p.status === "claimed" ? t("Says they paid ({0})", esc(p.method)) : p.status === "postponed" ? t("Postponed to {0}", p.until) : t("Waiting");
    return `${top(t("People"), { more: true })}<p class="note">${t("Swipe right to delete, left to edit")}</p>
  ${card(t("Split bills"), splits.length ? splits.map((s) => `<div>${list([row({ title: `${esc(s.title)} · ${egp(s.total)}`, del: () => remove("/items/split/" + s.id) })])}${list(s.people.map((p, i) => `<div class="row"><span class="grow"><span class="t">${esc(p.name)}</span><span class="s">${status(p)}</span></span><span class="v ${p.status === "received" ? "pos" : ""}">${amt(p.share)}</span>${local.account && p.status !== "received" ? `<button class="pill" ${on(() => local.account.share(p.token).then((copied) => copied && toast(t("Link copied"))))}>${t("Link")}</button>` : ""}${p.status !== "received" ? `<button class="pill" ${on(() => splitReceive(s, p, i))}>${t("Confirm received")}</button>` : ""}</div>`))}</div>`).join("") : empty(), plusBtn(splitNew))}
  ${card(t("Debts"), debts.length ? list(debts.map((d) => row({ title: esc(d.person), sub: `${d.direction === "i_owe" ? t("I owe") : t("Owes me")}${d.due ? " · " + d.due : ""}`, value: d.paid >= d.amount ? t("Paid") : amt(d.amount - d.paid), cls: d.direction === "i_owe" ? "neg" : "pos", tap: () => debtEdit(d), edit: () => debtEdit(d), del: () => remove("/items/debt/" + d.id) }))) : empty(), plusBtn(debtNew))}
  ${card(t("Money held for others"), held.length ? list(held.map((h) => row({ title: esc(h.person), value: `${amt(h.remaining)} <span class="pill">${t("Return")}</span>`, tap: () => heldReturn(h), edit: () => heldReturn(h), del: () => remove("/items/amana/" + h.id) }))) : empty(), plusBtn(heldNew))}`;
  }
  function plan() {
    const budgets = items("budget"), goals = items("goal"), bills = items("bill").sort((a, b) => a.due.localeCompare(b.due)), gam = items("gameya"), res = items("reserve");
    const gone = (kindName, i) => () => remove(`/items/${kindName}/${i.id}`);
    return `${top(t("Plan"), { more: true })}
  ${card(t("Budgets this month"), budgets.length ? list(budgets.map((b) => row({ title: catName2(b.category), sub: `${bar(b.spent, b.limit)}${b.spent > b.limit ? `<span class="neg">${t("Over budget")}</span>` : b.spent * 100 >= b.limit * 80 ? t("Close to the limit") : ""}`, value: `${amt(b.spent)} / ${amt(b.limit)}`, tap: () => go("budget", b.id), edit: () => budgetSheet(b), del: gone("budget", b) }))) : empty(), plusBtn(() => budgetSheet()))}
  ${card(t("Savings goals"), goals.length ? list(goals.map((g) => row({ title: esc(g.title), sub: bar(g.saved, g.target).replace(/class="(near|over)"/, 'class=""'), value: `${amt(g.saved)} / ${amt(g.target)}`, tap: () => goalEdit(g), edit: () => goalEdit(g), del: gone("goal", g) }))) : empty(), plusBtn(goalNew))}
  ${card(t("Monthly bills and installments"), bills.length ? list(bills.map((b) => row({ title: esc(b.title), sub: b.due < S.today ? `<span class="neg">${t("Overdue")} · ${b.due}</span>` : b.due, value: `${amt(b.amount)} <span class="pill">${t("Pay")}</span>`, tap: () => billPay(b), edit: () => billSheet(b), del: gone("bill", b) }))) : empty(), plusBtn(() => billSheet()))}
  ${card(t("Gam'eya"), gam.length ? list(gam.map((g) => row({ title: esc(g.title), sub: `${g.paid} / ${g.months} · ${t("Payout")} ${num(g.monthly * g.months)} · ${g.turnDate}${g.next ? ` · ${t("Next installment")} ${g.next}` : ""}`, value: amt(g.monthly), tap: () => go("gameya", g.id), edit: () => gameyaEdit(g), del: gone("gameya", g) }))) : empty(), plusBtn(gameyaNew))}
  ${card(t("Reserved"), res.length ? list(res.map((r) => row({ title: esc(r.title), value: amt(r.remaining), tap: () => reserveEdit(r), edit: () => reserveEdit(r), del: gone("reserve", r), chevron: true }))) : empty(), plusBtn(reserveNew))}`;
  }
  var filt = { period: "month", account: "" };
  function budget(id) {
    const b = items("budget").find((i) => i.id === id);
    if (!b) return plan();
    const ids = [b.category, ...S.cats.filter((c) => c.parent === b.category).map((c) => c.id)];
    const { week } = periods();
    const from = filt.period === "week" ? week : filt.period === "month" ? S.today.slice(0, 7) : "";
    const rows = S.txs.filter((x) => x.type === "expense" && ids.includes(x.category) && (filt.period === "month" ? x.date.startsWith(from) : x.date >= from) && (!filt.account || x.account === Number(filt.account)));
    return `${top(catName2(b.category), { edit: () => budgetSheet(b) })}
  <div class="hero"><b class="dim">${t("Total shown")}</b><div class="big">${egp(rows.reduce((n, x) => n + x.amount, 0))}</div><div class="dim">${t("Month")}: ${amt(b.spent)} / ${amt(b.limit)}</div></div>
  <div class="two">${select(filt, "period", t("Period"), [["week", t("This week")], ["month", t("This month")], ["all", t("All time")]], true)}${select(filt, "account", t("Account"), [["", t("All accounts")], ...accOptions()], true)}</div>
  ${card("", txList(rows))}`;
  }
  var gpay = {};
  function gameya(id) {
    const g = items("gameya").find((i) => i.id === id);
    if (!g) return plan();
    return `${top(esc(g.title), { edit: () => gameyaEdit(g) })}
  ${card("", kv([[t("Monthly payment"), egp(g.monthly)], [t("Number of months"), g.months], [t("Payments already made"), `${g.paid} / ${g.months}`], [`${t("Payout")} · ${g.turnDate}`, egp(g.monthly * g.months)], g.next && [t("Next installment"), g.next]]))}
  ${card("", `${select(gpay, "account", t("Account"), accOptions())}<div class="two">${g.paid < g.months ? btn(t("Pay installment"), async () => {
      if (await sure()) post(`/items/gameya/${g.id}/pay`, gpay, { keep: true });
    }, "primary") : ""}${g.received ? "" : btn(t("Receive payout"), async () => {
      if (await sure()) post(`/items/gameya/${g.id}/receive`, gpay, { keep: true });
    })}</div>`)}
  ${card(t("Installments paid"), txList(S.txs.filter((x) => x.category === "gameya" && x.note === g.title)))}
  ${btn(t("Delete"), async () => {
      if (await sure()) {
        if (await act(() => api("DELETE", "/items/gameya/" + g.id), { keep: true })) back();
      }
    }, "danger")}`;
  }
  var subs = (c) => S.cats.filter((x) => x.parent === c.id);
  var categories = () => `${top(t("Categories"), { plus: () => categorySheet() })}<p class="note">${t("Swipe right to delete, left to edit")}</p>
  ${card("", list(S.cats.filter((c) => !c.parent).map((c) => row({ title: catName2(c.id), sub: c.id === "other" ? t("Cannot be deleted") : subs(c).length ? subs(c).length === 1 ? t("1 subcategory") : t("{0} subcategories", subs(c).length) : t("No subcategories"), chevron: true, tap: () => go("category", c.id), edit: () => categorySheet(c), del: c.id === "other" ? null : () => categorySheet(c) }))))}`;
  function tagSheet(cat, tag) {
    const v = { name: tag || "" };
    const keep = () => P.tags?.[cat] || [];
    sheet(tag ? "#" + esc(tag) : t("New tag"), () => `${field(v, "name", t("Name"))}
    ${btn(tag ? t("Rename") : t("Add"), async () => {
      const name = v.name.trim().replace(/^#/, "");
      if (!name) return;
      if (tag) await api("POST", "/tags/rename", { tag, name });
      close();
      local.setPrefs({ tags: { ...P.tags, [cat]: [.../* @__PURE__ */ new Set([...keep().filter((x) => x !== tag), name])] }, hiddenTags: [...(P.hiddenTags || []).filter((x) => x !== name), ...tag && tag !== name ? [tag] : []] });
      load();
    }, "primary")}
    ${tag ? btn(t("Delete"), async () => {
      if (!await sure()) return;
      await api("POST", "/tags/delete", { tag });
      close();
      local.setPrefs({ tags: { ...P.tags, [cat]: keep().filter((x) => x !== tag) }, hiddenTags: [...P.hiddenTags || [], tag] });
      load();
    }, "danger") : ""}`, v);
  }
  function category(id) {
    const c = S.cats.find((x) => x.id === id);
    if (!c) return categories();
    return `${top(catName2(id), { edit: () => categorySheet(c) })}
  ${c.parent ? "" : card(t("Subcategories"), subs(c).length ? list(subs(c).map((s) => row({ title: catName2(s.id), chevron: true, tap: () => go("category", s.id), edit: () => categorySheet(s), del: () => categorySheet(s) }))) : empty(), plusBtn(() => categorySheet(null, c.id)))}
  ${card(t("Tags"), `<div class="chips">${tagsFor(id).map((g) => `<button class="chip" ${on(() => tagSheet(id, g))}>${esc(g)}</button>`).join("") || empty()}</div>`, plusBtn(() => tagSheet(id)))}`;
  }
  function assets() {
    const list_ = items("asset"), value = list_.reduce((n, a) => n + a.value, 0);
    const certs = S.accounts.reduce((n, a) => n + (a.meta?.cert?.amount || 0), 0);
    return `${top(t("Assets"), { plus: assetSheet })}
  <div class="hero"><b class="dim">${t("Net worth (money + assets)")}</b><div class="big">${egp(S.total + value + certs - S.accounts.filter((a) => a.type === "credit").reduce((n, a) => n + Math.max(0, -a.balance), 0))}</div><div class="dim">${t("Assets value")}: ${egp(value)}${certs ? ` · ${t("Linked certificate")}: ${egp(certs)}` : ""}</div></div>
  ${card(t("Assets"), list_.length ? list(list_.map((a) => row({ title: esc(a.title || t(ASSETS[a.type])), sub: `<span class="num">${a.qty} × ${num(a.type === "other" ? a.price : S.prices[a.type] || 0)}</span>${a.gain !== null && a.gain !== void 0 ? `<br><span class="num ${a.gain < 0 ? "neg" : "pos"}">${a.gain > 0 ? "+" : ""}${num(a.gain)}</span>` : ""}`, value: egp(a.value), tap: () => assetEdit(a), edit: () => assetEdit(a), del: () => remove("/items/asset/" + a.id) }))) : empty())}
  ${btn(t("Today's prices (you enter them)"), priceSheet)}`;
  }
  var fc = null;
  function forecast() {
    if (fc?.of !== S) {
      const of = S;
      fc = { of };
      api("GET", "/forecast").then((d2) => {
        fc = { of, d: d2 };
        draw();
      });
    }
    const d = fc.d;
    if (!d) return top(t("Forecast")) + empty(t("Calculating…"));
    const vals = d.points.map((p) => p.balance), min = Math.min(0, ...vals), max = Math.max(1, ...vals);
    const line = vals.map((v, i) => `${(i / (vals.length - 1) * 300).toFixed(1)},${(100 - (v - min) / (max - min) * 92 - 4).toFixed(1)}`).join(" ");
    const coming = d.points.flatMap((p) => p.events.map((e) => ({ ...e, date: p.date }))).slice(0, 15);
    return `${top(t("Forecast"), { plus: () => salarySheet() })}
  <div class="alert ${d.tight ? "red" : "ok"}">${icon(d.tight ? "warn" : "check", 18)}<span>${d.tight ? t("Money will run short on {0}", d.tight) : t("No shortfall in the next 60 days")}</span></div>
  ${card("", `<svg viewBox="0 0 300 100" style="width:100%;color:var(--accent)" preserveAspectRatio="none"><polyline points="${line}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="note" style="display:flex;justify-content:space-between"><span>${d.points[0].date}</span><span>${d.points.at(-1).date}</span></div>${kv([[t("Lowest point"), egp(d.low.balance), d.low.date]])}<p class="note">${t("Includes bills, card payments, installments, certificate interest and expected income, minus your average daily spending of {0} EGP.", num(d.perDay))}</p>`)}
  ${card(t("Expected monthly income"), items("salary").length ? list(items("salary").map((i) => row({ title: esc(i.title), sub: `${t("Day")} ${i.day}`, value: egp(i.amount), tap: () => salarySheet(i), edit: () => salarySheet(i), del: () => remove("/items/salary/" + i.id) }))) : empty(), plusBtn(() => salarySheet()))}
  ${card(t("What is coming"), coming.length ? list(coming.map((e) => row({ title: esc(e.label), sub: e.date, value: `${e.amount > 0 ? "+" : "−"}${amt(Math.abs(e.amount))}`, cls: e.amount > 0 ? "pos" : "neg" }))) : empty())}`;
  }
  var go_ = {};
  function trips() {
    const routes = items("route"), packs = items("pack"), outings = items("trip");
    const opts = (i) => go_[i] || (go_[i] = { account: defaultAccount(), back: false, trip: "" });
    const tripField = (v) => outings.length ? select(v, "trip", t("Trip"), [["", t("No trip")], ...outings.map((x) => [x.id, x.title])]) : "";
    const acc = (v) => select(v, "account", t("Account"), accOptions());
    const item = (key, title, total, body) => `<details data-key="${key}"><summary class="row" style="list-style:none"><span class="grow t">${title}</span><span class="v">${egp(total)}</span></summary><div style="display:flex;flex-direction:column;gap:10px;padding-bottom:8px">${body}</div></details>`;
    const gone = (k, i) => btn(t("Delete"), () => remove(`/items/${k}/${i.id}`), "danger");
    return `${top(t("Routes and outings"))}
  ${card(t("My routes"), routes.length ? list(routes.map((r) => {
      const v = opts(r.id);
      return item("r" + r.id, esc(r.title), r.total, `${kv(r.legs.map((l) => [`${esc(l.from)} › ${esc(l.to)}`, egp(l.fare)]))}${check(v, "back", t("Return trip (reversed)"))}${acc(v)}${tripField(v)}${btn(t("Log route"), () => post(`/items/route/${r.id}/go`, { ...v, back: v.back ? "on" : "" }, { keep: true }), "primary")}${gone("route", r)}`);
    })) : empty(), plusBtn(routeSheet))}
  ${card(t("Ready-made packs"), packs.length ? list(packs.map((p) => {
      const v = opts(p.id);
      return item("p" + p.id, esc(p.title), p.total, `${p.gone ? `<p class="note neg">${t("The route in this pack was deleted")}</p>` : ""}${kv(p.lines.map((l) => [esc(l.title), egp(l.amount), catName2(l.category)]))}${acc(v)}${tripField(v)}${btn(t("Log everything"), () => post(`/items/pack/${p.id}/go`, v, { keep: true }), "primary")}${gone("pack", p)}`);
    })) : empty(), plusBtn(packSheet))}
  ${card(t("Trips and outings"), outings.length ? list(outings.map((x) => {
      const v = opts(x.id);
      return item("t" + x.id, `${esc(x.title)}<span class="s">${x.start}</span>`, x.spent, `${x.budget ? bar(x.spent, x.budget) : ""}${kv([x.budget && [t("Trip budget"), egp(x.budget)], [t("Still planned"), egp(x.left)]])}${list(x.planned.map((p) => row({ title: esc(p.title), sub: `${catName2(p.category)} · ${p.done ? t("Logged") : t("Planned")}`, value: p.done ? amt(p.amount) : `${amt(p.amount)} <span class="pill">${t("Log it")}</span>`, tap: p.done ? null : () => post(`/items/trip/${x.id}/log`, { pid: p.pid, account: v.account }, { keep: true }), del: () => post(`/items/trip/${x.id}/unplan`, { index: p.pid }, { keep: true }) })))}${acc(v)}${btn(t("Add a planned item"), () => plannedSheet(x))}${gone("trip", x)}<p class="note">${t("Deleting a trip keeps its transactions")}</p>`);
    })) : empty(), plusBtn(tripSheet))}`;
  }
  function share(name, text) {
    const native = window.webkit?.messageHandlers?.share;
    if (native) return native.postMessage({ name, text });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text])), download: name });
    a.click();
  }
  var exportJson = async () => share(`masareefy-backup-${S.today}.json`, await local.backup());
  var exportCsv = () => api("GET", "/export.csv").then((text) => share(`masareefy-${S.today}.csv`, text));
  function pickFile(accept, then) {
    const input = Object.assign(document.createElement("input"), { type: "file", accept });
    input.style.display = "none";
    input.onchange = () => {
      const f = input.files[0];
      input.remove();
      if (f) f.text().then((text) => then(text, f.name));
    };
    document.body.append(input);
    input.click();
  }
  var restore = () => pickFile(".json,.csv", async (text, name) => {
    if (name.toLowerCase().endsWith(".json")) {
      if (!await popup({ title: t("Replace everything with this backup?"), yes: t("Restore") })) return;
      act(() => local.restore(text), { keep: true, done: t("Restored") });
    } else {
      act(async () => {
        const r = await api("POST", "/import", { text });
        setTimeout(() => toast(t("{0} transactions imported", r.count)), 0);
      }, { keep: true, done: "" });
    }
  });
  var reset = () => sheet(t("Reset all data?"), () => `<p>${t("This erases every transaction, account, plan and debt. It cannot be undone.")}</p>${btn(t("Export a backup first"), exportJson)}${btn(t("Erase everything"), async () => {
    if (await sure()) {
      await local.reset();
      closeAll();
      await load();
      tab("home");
    }
  }, "dangerfill")}${btn(t("Cancel"), close)}`);
  var st = { account: "", text: "", name: "", flip: false, keep: true };
  function statement() {
    const review2 = async (commit) => {
      try {
        const r = await api("POST", "/statement", { account: st.account, text: st.text, flip: st.flip ? "on" : "", keep: st.keep ? "on" : "", commit });
        if (commit) {
          st.text = st.name = "";
          closeAll();
          await load();
          return toast(t("{0} transactions imported", r.count));
        }
        sheet(t("Check before importing"), () => `${kv([[t("New transactions"), r.count], [t("Already recorded (skipped)"), r.dups], [t("Unreadable lines"), r.skipped]])}
        ${list(r.rows.slice(0, 8).map((x) => row({ title: esc(x.note || "—"), sub: x.date + (x.dup ? " · " + t("skipped") : ""), value: `${x.type === "income" ? "+" : "−"}${num(x.amount)}`, cls: x.type === "income" ? "pos" : "neg" })))}
        ${r.count ? btn(t("Import"), () => review2(true), "primary") : ""}`);
      } catch (e) {
        toast(errText(e));
      }
    };
    return `${top(t("Import bank statement"))}<p class="note">${t("Download the statement from your bank as a CSV file, then choose it here.")}</p>
  ${card("", `${select(st, "account", t("Account"), accOptions())}<div><div class="sec" style="margin:0 0 6px">${t("Statement file (CSV)")}</div>${btn(esc(st.name) || t("Choose a file"), () => pickFile(".csv,.txt,.tsv", (text, name) => {
      st.text = text;
      st.name = name;
      draw();
    }))}</div>
    ${check(st, "flip", t("Swap income and expense"))}${check(st, "keep", t("These are already inside my current balance (keep it)"))}${btn(t("Preview"), () => st.text ? review2(false) : toast(t("Choose a file")), "primary")}`)}`;
  }
  var data = () => `${top(t("Data"))}
  <div class="sec">${t("Import")}</div>${card("", list([row({ title: t("Bank statement"), sub: "CSV", chevron: true, tap: () => go("statement") }), row({ title: t("Backup file"), sub: t("CSV or JSON"), chevron: true, tap: restore }), row({ title: t("Bank SMS"), chevron: true, tap: () => go("sms") })]))}
  <div class="sec">${t("Export")}</div>${card("", list([row({ title: t("Export JSON"), sub: t("Everything, as a backup"), chevron: true, tap: exportJson }), row({ title: t("Export CSV"), sub: t("Transactions, for Excel"), chevron: true, tap: exportCsv })]))}
  <div class="sec">${t("Reset")}</div>${card("", list([row({ title: `<span class="neg">${t("Reset all data")}</span>`, sub: t("Start again from an empty app"), chevron: true, tap: reset })]))}`;
  var smsBox = { text: "" };
  var sms = () => `${top(t("Bank SMS"))}<p class="note">${t("A shortcut on your iPhone sends bank messages to Masareefy. You set it up once.")}</p>
  ${card(t("Set up on iPhone"), [
    t("Open the Shortcuts app, then Automation, then add a new one."),
    t("Choose Message. Set it to messages that contain EGP, and Run Immediately."),
    t('Add "URL Encode" and give it the Shortcut Input (the message).'),
    t('Add "Open URLs" with: {0} followed by the encoded text.', local.account ? `${location.origin}/?sms=` : "masareefy://sms?text=")
  ].map((x, i) => `<div class="row"><span class="icon" style="width:28px;height:28px">${i + 1}</span><span class="grow">${x}</span></div>`).join(""))}
  ${card(t("Or paste a message"), `<textarea class="in-box" id="smstext" rows="3" style="padding:12px 14px">${esc(smsBox.text)}</textarea>${btn(t("Review"), () => smsBox.text.trim() && smsSheet(smsBox.text), "primary")}`)}`;
  document.addEventListener("input", (e) => {
    if (e.target.id === "smstext") smsBox.text = e.target.value;
  });
  function choose(title, key, options) {
    sheet(title, () => list(options.map(([id, n]) => row({ title: n, value: (P[key] ?? options[0][0]) === id ? icon("check", 20) : "", tap: () => {
      close();
      setPrefs({ [key]: id });
    } }))));
  }
  function nameSheet() {
    const v = { name: P.name || "" };
    sheet(t("Your name"), () => field(v, "name", t("Name")) + btn(t("Save"), () => {
      close();
      setPrefs({ name: v.name.trim().slice(0, 30) });
    }, "primary"), v);
  }
  var photo = () => pickImage((url) => setPrefs({ photo: url }));
  function pickImage(then) {
    const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
    input.style.display = "none";
    input.onchange = () => {
      const f = input.files[0];
      input.remove();
      if (!f) return;
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas"), side = Math.min(img.width, img.height);
        c.width = c.height = 160;
        c.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 160, 160);
        URL.revokeObjectURL(img.src);
        then(c.toDataURL("image/jpeg", 0.8));
      };
      img.src = URL.createObjectURL(f);
    };
    document.body.append(input);
    input.click();
  }
  function numberSheet(title, value, save) {
    const v = { n: String(value) };
    sheet(title, () => money(v, "n", title) + btn(t("Save"), () => save(v.n), "primary"), v);
  }
  function settings() {
    const line = (title, value, tap) => row({ title: t(title), value, tap, chevron: false });
    return `${top(t("Settings"))}
  <div class="sec">${t("Account")}</div>${card("", list([line("Profile photo", `<span class="avatar" style="display:flex;align-items:center;justify-content:center;${P.photo ? `background-image:url(${P.photo})` : ""}">${P.photo ? "" : esc((P.name || "me").slice(0, 2).toUpperCase())}</span>`, photo), line("Username", esc(P.name || "—"), nameSheet)]))}
  <div class="sec">${t("Preferences")}</div>${card("", list([
      line("Language", P.lang === "ar" ? "العربية" : "English", () => choose(t("Language"), "lang", [["en", "English"], ["ar", "العربية"]])),
      line("Dark mode", `<span class="switch ${P.dark ? "on" : ""}" style="display:block"></span>`, () => setPrefs({ dark: !P.dark })),
      line("Week starts on", t({ sat: "Saturday", sun: "Sunday", mon: "Monday" }[P.weekStart || "sat"]), () => choose(t("Week starts on"), "weekStart", [["sat", t("Saturday")], ["sun", t("Sunday")], ["mon", t("Monday")]])),
      line("Salary day", P.salaryDay || "—", () => numberSheet(t("Salary day"), P.salaryDay || "", (n) => {
        close();
        setPrefs({ salaryDay: Math.min(31, Math.max(0, parseInt(n, 10) || 0)) || "" });
      })),
      line("Default account", esc(accName2(defaultAccount())), () => choose(t("Default account"), "defaultAccount", accOptions()))
    ]))}
  <div class="sec">${t("Money and fees")}</div>${card("", list([
      row({ title: t("Categories and tags"), chevron: true, tap: () => go("categories") }),
      row({ title: t("Accounts"), chevron: true, tap: () => go("accounts") }),
      row({ title: t("Plan"), chevron: true, tap: () => tab("plan") }),
      line("Big spend warning", S.bigPct + "%", () => numberSheet(t("Warn when one expense reaches this % of available"), S.bigPct, (n) => post("/alerts", { bigPct: n }))),
      line("InstaPay fee", `<span class="num">${S.fee.rate}%</span>`, () => feeRuleSheet())
    ]))}
  <div class="sec">${t("App")}</div>${card("", list([row({ title: t("Data"), chevron: true, tap: () => go("data") }), line("Version", "0.4")]))}
  ${local.account ? `<div class="sec">${t("Sign in")}</div>${card("", list([
      row({ title: t("Change password"), chevron: true, tap: passwordSheet }),
      row({ title: t("Log out"), tap: () => local.account.logout() }),
      row({ title: t("Log out other devices"), tap: () => post("/logout-others", {}, { done: t("Saved") }) }),
      row({ title: `<span class="neg">${t("Delete my account")}</span>`, tap: deleteMeSheet })
    ]))}` : ""}
  <p class="note">${local.account ? t("Your data is stored on your own server. Export a backup now and then.") : t("Your data is stored only on this iPhone. Export a backup now and then.")}</p>`;
  }
  var secret = (v, k, label) => field(v, k, label, { type: "password" });
  function passwordSheet() {
    const v = { current: "", password: "" };
    sheet(t("Change password"), () => secret(v, "current", t("Current password")) + secret(v, "password", t("New password (8 or more)")) + btn(t("Save"), () => post("/password", v), "primary"), v);
  }
  function deleteMeSheet() {
    const v = { password: "" };
    sheet(t("Delete my account"), () => `<p>${t("This erases every transaction, account, plan and debt. It cannot be undone.")}</p>` + btn(t("Export a backup first"), exportJson) + secret(v, "password", t("Current password")) + btn(t("Delete my account"), async () => {
      if (!await sure()) return;
      try {
        await api("POST", "/delete-me", v);
        location.reload();
      } catch (e) {
        toast(errText(e));
      }
    }, "dangerfill"), v);
  }
  function feeRuleSheet() {
    const v = { rate: String(S.fee.rate), min: plain(S.fee.min), max: plain(S.fee.max) };
    sheet(t("InstaPay fee"), () => money(v, "rate", t("Rate %")) + money(v, "min", t("Minimum")) + money(v, "max", t("Maximum")) + `<p class="note">${t("Check this against your bank’s current tariff.")}</p>` + btn(t("Save"), () => post("/settings", v), "primary"), v);
  }
  function welcome() {
    const v = { lang: "en", name: "", weekStart: "sat", salaryDay: "" };
    sheet(t("Welcome to Masareefy"), () => `${chips(v, "lang", [["en", "English"], ["ar", "العربية"]], { label: "Language · اللغة" })}
    ${field(v, "name", t("Your name"))}
    ${chips(v, "weekStart", [["sat", t("Saturday")], ["sun", t("Sunday")], ["mon", t("Monday")]], { label: t("My week starts on") })}
    ${money(v, "salaryDay", t("My salary arrives on day"), { hint: "25" })}
    ${btn(t("Start"), () => {
      close();
      setPrefs({ ...v, name: v.name.trim().slice(0, 30), salaryDay: Math.min(31, parseInt(v.salaryDay, 10) || 0) || "", welcomed: true });
    }, "primary")}`, v);
  }
  start({ home, more, accounts, account, transactions, reports, people, plan, budget, gameya, categories, category, assets, forecast, trips, data, statement, sms, settings }, () => txSheet());
  window.openURL = (url) => {
    const m = /^masareefy:\/\/sms\/?\?text=(.*)$/s.exec(url);
    if (m) load().then(() => smsSheet(decodeURIComponent(m[1].replace(/\+/g, " "))));
  };
  load().then(() => {
    if (!P.welcomed) welcome();
    const sent = local.account && new URLSearchParams(location.search).get("sms");
    if (sent) {
      history.replaceState(null, "", "/");
      smsSheet(sent.slice(0, 500));
    }
    window.webkit?.messageHandlers?.ready?.postMessage("");
  }).catch((e) => {
    console.error(e);
    const app = document.getElementById("app");
    app.innerHTML = '<main class="page"><h1>Masareefy</h1><p></p></main>';
    app.querySelector("p").textContent = "Your data could not be opened. Nothing was changed. " + e.message;
    const native = window.webkit?.messageHandlers?.recover;
    if (native) {
      const b = Object.assign(document.createElement("button"), { className: "btn primary", textContent: "Go back to the last copy that opened" });
      b.onclick = () => native.postMessage("");
      app.querySelector("main").append(b);
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && S && !document.querySelector(".sheet")) load();
  });
  if (!window.webkit?.messageHandlers?.store) window.__app = { api, load, local, go, tab };
})();
