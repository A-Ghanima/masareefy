(() => {
  // server-src/pay.js
  var ar = !navigator.language || navigator.language.startsWith("ar");
  document.documentElement.lang = ar ? "ar" : "en";
  document.documentElement.dir = ar ? "rtl" : "ltr";
  var T = (a, e) => ar ? a : e;
  var el = (tag, props = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids);
    return e;
  };
  var url = "/api/pay/" + location.pathname.split("/")[2];
  var call = async (body) => {
    const res = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : void 0);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  };
  function show(s, message = "") {
    const card = el(
      "div",
      { className: "card" },
      el("p", { textContent: T(`أهلاً ${s.name}، نصيبك في «${s.title}» عند ${s.from}`, `Hi ${s.name}, your share of "${s.title}" owed to ${s.from}`) }),
      el("div", { className: "big", textContent: `${(s.share / 100).toLocaleString("en")} ${T("جنيه", "EGP")}` })
    );
    const act = (body) => call(body).then((n) => show(n, T("اتسجل", "Saved")), () => show(s, T("مقدرناش نسجل ده", "That could not be saved")));
    if (s.status === "received") card.append(el("p", { className: "pos", textContent: T("اتأكد الاستلام. شكراً", "Received and confirmed. Thank you.") }));
    else {
      if (s.status === "claimed") card.append(el("p", { textContent: T("مستني التأكيد", "Waiting for confirmation") }));
      if (s.status === "postponed") card.append(el("p", { textContent: T("اتأجل لـ ", "Postponed to ") + s.until }));
      for (const [id, a, e] of [["instapay", "دفعت بإنستاباي", "I paid by InstaPay"], ["wallet", "دفعت بمحفظة", "I paid by wallet"], ["cash", "دفعت كاش", "I paid cash"]])
        card.append(el("button", { className: "btn", textContent: T(a, e), onclick: () => act({ action: "paid", method: id }) }));
      if (s.left > 0 && s.maxDate) {
        const date = el("input", { className: "in-box", type: "date", max: s.maxDate });
        card.append(el("label", { className: "f" }, T("أأجل لحد", "Postpone until"), date), el("button", { className: "btn", textContent: T("أجّل", "Postpone"), onclick: () => date.value && act({ action: "postpone", until: date.value }) }));
      }
    }
    if (message) card.append(el("p", { className: "note", textContent: message }));
    document.getElementById("app").replaceChildren(el("main", { className: "page" }, el("h1", { textContent: "Masareefy" }), card));
  }
  call().then(show, () => {
    document.getElementById("app").textContent = T("اللينك ده مش موجود", "This link does not exist");
  });
})();
