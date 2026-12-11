/* =========================================================
   استلام الأجهزة — تطبيق دفتر صيانة يعمل بدون نت
   ========================================================= */
(function () {
  "use strict";

  var CFG = window.APP_CONFIG || {};
  var CODE_PREFIX = CFG.codePrefix || "MR";
  var CODE_PAD = CFG.codePadding || 4;

  var AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
                   "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  var state = {
    devices: [],
    filter: "all",
    query: "",
    current: null,      // record shown in detail view
    sugIndex: -1,
    sugItems: [],
    route: "intake"
  };

  /* ---------------- helpers ---------------- */
  function $(id) { return document.getElementById(id); }
  function pad(n, w) { var s = String(n); while (s.length < w) s = "0" + s; return s; }

  var AR_DIGITS = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9" };

  function norm(s) {
    if (!s) return "";
    s = String(s).toLowerCase();
    s = s.replace(/[\u064B-\u0652\u0670\u0640]/g, "");       // تشكيل وتطويل
    s = s.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
         .replace(/ؤ/g, "و").replace(/ئ/g, "ي");
    s = s.replace(/[٠-٩]/g, function (d) { return AR_DIGITS[d]; });
    s = s.replace(/[^0-9a-z\u0600-\u06FF]+/g, " ");
    return s.replace(/\s+/g, " ").trim();
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1, 2) + "-" + pad(d.getDate(), 2);
  }

  function fmtDate(iso) {
    if (!iso) return "";
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return iso;
    return Number(m[3]) + " " + AR_MONTHS[Number(m[2]) - 1] + " " + m[1];
  }

  function fmtDateTime(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return fmtDate(iso);
    var h = d.getHours(), mm = pad(d.getMinutes(), 2);
    var ap = h >= 12 ? "م" : "ص";
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return fmtDate(iso) + " - " + h12 + ":" + mm + " " + ap;
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /* ---------------- confirm sheet ---------------- */
  function askConfirm(opts) {
    return new Promise(function (resolve) {
      var back = document.createElement("div");
      back.className = "scan-overlay";
      back.style.background = "rgba(6,18,17,.6)";
      back.innerHTML =
        '<div class="card" style="max-width:360px;width:100%;text-align:center">' +
          '<h3 style="font-size:17px;margin-bottom:8px">' + esc(opts.title) + '</h3>' +
          '<p style="font-size:14px;color:#5b6b6a;margin-bottom:16px">' + esc(opts.body || "") + '</p>' +
          '<div style="display:flex;gap:9px">' +
            '<button type="button" class="btn btn-ghost" data-a="0" style="flex:1">' + esc(opts.cancel || "إلغاء") + '</button>' +
            '<button type="button" class="btn ' + (opts.danger ? "btn-danger" : "btn-primary") + '" data-a="1" style="flex:1">' + esc(opts.ok || "تأكيد") + '</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(back);
      back.addEventListener("click", function (ev) {
        var b = ev.target.closest("[data-a]");
        if (!b) return;
        document.body.removeChild(back);
        resolve(b.getAttribute("data-a") === "1");
      });
    });
  }

  /* ---------------- codes + QR ---------------- */
  function makeCode(seq) { return CODE_PREFIX + "-" + pad(seq, CODE_PAD); }

  function normCode(raw) {
    var s = norm(raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
    return s;
  }

  function findByCodeInput(raw) {
    var q = normCode(raw);
    if (!q) return null;
    var i, d;
    for (i = 0; i < state.devices.length; i++) {
      d = state.devices[i];
      if (normCode(d.code) === q) return d;
    }
    // لو كتب الأرقام بس: 1 أو 0001
    var digits = q.replace(/^[A-Z]+/, "");
    if (digits) {
      for (i = 0; i < state.devices.length; i++) {
        d = state.devices[i];
        if (normCode(d.code) === normCode(CODE_PREFIX) + pad(Number(digits), CODE_PAD)) return d;
        if (String(d.seq) === String(Number(digits))) return d;
      }
    }
    return null;
  }

  function qrSvg(text, px) {
    var q = qrcode(0, "M");
    q.addData(text);
    q.make();
    var n = q.getModuleCount(), quiet = 4, total = n + quiet * 2;
    var d = [], r, c;
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        if (q.isDark(r, c)) d.push("M" + (c + quiet) + " " + (r + quiet) + "h1v1h-1z");
      }
    }
    var size = px || 200;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size +
      '" viewBox="0 0 ' + total + " " + total + '" shape-rendering="crispEdges">' +
      '<rect x="0" y="0" width="' + total + '" height="' + total + '" fill="#ffffff"/>' +
      '<path d="' + d.join("") + '" fill="#000000"/></svg>';
  }

  /* ---------------- splash ---------------- */
  function startSplash() {
    var splash = $("splash"), logo = $("splashLogo");
    var shop = CFG.shopName || "Dr Phone";
    $("splashTitle").textContent = shop;
    $("splashSub").textContent = CFG.credit || "";
    document.title = shop;

    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      var ms = Number(CFG.splashMs);
      if (isNaN(ms)) ms = 1500;
      setTimeout(function () {
        // التطبيق بيترسم تحت الشاشة الأول، بعدين الشاشة بتختفي — مفيش وميض أبيض
        $("app").hidden = false;
        splash.classList.add("is-out");
        setTimeout(function () { splash.hidden = true; }, 450);
      }, ms);
    }

    function showMark() {
      if (logo.naturalWidth > 0) logo.hidden = false;
    }
    logo.addEventListener("load", function () { showMark(); finish(); });
    logo.addEventListener("error", function () { logo.hidden = true; finish(); });
    if (logo.complete) { showMark(); finish(); }
    // شبكة أمان: لو الصورة اتأخرت
    setTimeout(finish, 1800);
  }

  /* ---------------- routing ---------------- */
  function parseHash() {
    var h = (location.hash || "").replace(/^#\/?/, "");
    var parts = h.split("/");
    if (parts[0] === "list") return { name: "list" };
    if (parts[0] === "lookup") return { name: "lookup" };
    if (parts[0] === "d" && parts[1]) return { name: "device", param: decodeURIComponent(parts[1]) };
    return { name: "intake" };
  }

  function go(name, param) {
    var h = name === "device" ? "#/d/" + encodeURIComponent(param) : "#/" + name;
    if (location.hash === h) { render(); } else { location.hash = h; }
  }

  function setTab(name) {
    var tabs = document.querySelectorAll(".tab");
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute("data-go") === name;
      tabs[i].classList.toggle("is-on", on);
    }
    $("btnHome").hidden = (name === "intake");
    var titles = { intake: "استلام جهاز", list: "كل الأجهزة", lookup: "بحث بالكود", device: "بيانات الجهاز" };
    $("topbarTitle").textContent = titles[name] || "استلام جهاز";
  }

  function showView(id) {
    ["view-intake", "view-list", "view-lookup", "view-device"].forEach(function (v) {
      $(v).hidden = (v !== id);
    });
    window.scrollTo(0, 0);
  }

  function render() {
    var r = parseHash();
    state.route = r.name;
    if (r.name === "list") { setTab("list"); showView("view-list"); renderList(); }
    else if (r.name === "lookup") { setTab("lookup"); showView("view-lookup"); renderRecent(); }
    else if (r.name === "device") {
      setTab("device"); showView("view-device");
      var rec = null;
      for (var i = 0; i < state.devices.length; i++) {
        if (normCode(state.devices[i].code) === normCode(r.param)) { rec = state.devices[i]; break; }
      }
      if (!rec) rec = findByCodeInput(r.param);
      state.current = rec;
      renderDevice(rec, r.param);
    } else { setTab("intake"); showView("view-intake"); updateHero(); }
  }

  /* ---------------- autocomplete ---------------- */
  var sugPool = null;

  function buildSugPool() {
    var used = {}, i, d, key;
    for (i = 0; i < state.devices.length; i++) {
      d = state.devices[i];
      key = norm(d.device);
      if (!key) continue;
      if (!used[key]) used[key] = { n: d.device, count: 0, last: 0 };
      used[key].count++;
      var t = new Date(d.createdAt || 0).getTime() || 0;
      if (t > used[key].last) used[key].last = t;
    }

    var pool = [], seen = {};
    Object.keys(used).forEach(function (k) {
      pool.push({ n: used[k].n, used: true, count: used[k].count, last: used[k].last });
      seen[k] = true;
    });
    var starter = window.STARTER_DEVICES || [];
    for (i = 0; i < starter.length; i++) {
      var s = starter[i];
      if (seen[norm(s.n)]) continue;
      pool.push({ n: s.n, used: false, count: 0, last: 0, brand: s.b, aliases: s.a });
      seen[norm(s.n)] = true;
    }
    for (i = 0; i < pool.length; i++) {
      pool[i]._n = norm(pool[i].n);
      pool[i]._s = pool[i]._n + " " + norm((pool[i].brand || "") + " " + ((pool[i].aliases || []).join(" ")));
      pool[i]._i = i;
    }
    sugPool = pool;
  }

  function suggest(query, limit) {
    if (!sugPool) buildSugPool();
    var q = norm(query);
    if (!q) return [];
    var tokens = q.split(" ").filter(Boolean);
    var out = [];
    for (var i = 0; i < sugPool.length; i++) {
      var e = sugPool[i], ok = true;
      for (var t = 0; t < tokens.length; t++) {
        if (e._s.indexOf(tokens[t]) === -1) { ok = false; break; }
      }
      if (!ok) continue;
      var score = 0;
      if (e._n.indexOf(q) === 0) score += 120;
      else if (e._n.indexOf(q) > 0) score += 60;
      if (e._n.split(" ").indexOf(tokens[0]) === 0) score += 30;
      if (e.used) score += 45 + Math.min(e.count, 8) * 3;
      score -= (e._i || 0) * 0.01;
      out.push({ e: e, s: score });
    }
    out.sort(function (a, b) { return b.s - a.s; });
    return out.slice(0, limit || 8).map(function (x) { return x.e; });
  }

  function highlight(name, query) {
    var q = String(query || "").trim();
    if (!q) return esc(name);
    var idx = name.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return esc(name);
    return esc(name.slice(0, idx)) + "<mark>" + esc(name.slice(idx, idx + q.length)) + "</mark>" + esc(name.slice(idx + q.length));
  }

  function closeSuggest() {
    var list = $("deviceList");
    list.hidden = true;
    list.innerHTML = "";
    state.sugItems = [];
    state.sugIndex = -1;
  }

  function renderSuggest() {
    var input = $("device");
    var q = input.value;
    var list = $("deviceList");
    if (!norm(q)) { closeSuggest(); return; }
    var items = suggest(q, 8);
    state.sugItems = items;
    state.sugIndex = -1;
    if (!items.length) { closeSuggest(); return; }
    list.innerHTML = items.map(function (e, i) {
      return '<li class="combo-item" role="option" data-i="' + i + '">' +
        '<span class="ci-name">' + highlight(e.n, q) + '</span>' +
        '<span class="ci-tag">' + (e.used ? "استخدمته قبل كده" : esc(e.brand || "")) + '</span>' +
        '</li>';
    }).join("");
    list.hidden = false;
  }

  function pickSuggest(i) {
    var e = state.sugItems[i];
    if (!e) return;
    $("device").value = e.n;
    closeSuggest();
    $("err-device").hidden = true;
    $("faults").focus();
  }

  function moveSuggest(delta) {
    if (!state.sugItems.length) return;
    state.sugIndex += delta;
    if (state.sugIndex < 0) state.sugIndex = state.sugItems.length - 1;
    if (state.sugIndex >= state.sugItems.length) state.sugIndex = 0;
    var nodes = $("deviceList").querySelectorAll(".combo-item");
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.toggle("is-active", i === state.sugIndex);
    var active = nodes[state.sugIndex];
    if (active && active.scrollIntoView) active.scrollIntoView({ block: "nearest" });
  }

  /* ---------------- intake form ---------------- */
  function syncChips() {
    var text = $("faults").value;
    var chips = document.querySelectorAll("#faultChips .chip");
    for (var i = 0; i < chips.length; i++) {
      var f = chips[i].getAttribute("data-fault");
      chips[i].classList.toggle("is-on", text.indexOf(f) !== -1);
    }
  }

  function toggleFault(f) {
    var ta = $("faults");
    var parts = ta.value.split("،").map(function (s) { return s.trim(); }).filter(Boolean);
    var idx = -1;
    for (var i = 0; i < parts.length; i++) { if (parts[i] === f) { idx = i; break; } }
    if (idx >= 0) parts.splice(idx, 1); else parts.push(f);
    ta.value = parts.join("، ");
    syncChips();
  }

  function resetIntake() {
    $("customer").value = "";
    $("phone").value = "";
    $("device").value = "";
    $("faults").value = "";
    $("notes").value = "";
    $("receivedAt").value = todayISO();
    $("err-customer").hidden = true;
    $("err-device").hidden = true;
    closeSuggest();
    syncChips();
  }

  function saveDevice(ev) {
    if (ev) ev.preventDefault();
    var customer = $("customer").value.trim();
    var device = $("device").value.trim();
    var ok = true;
    if (!customer) { $("err-customer").hidden = false; ok = false; } else { $("err-customer").hidden = true; }
    if (!device) { $("err-device").hidden = false; ok = false; } else { $("err-device").hidden = true; }
    if (!ok) { if (!customer) $("customer").focus(); else $("device").focus(); return; }

    var btn = $("btnSave");
    var btnHtml = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = "بيحفظ...";

    var now = new Date();
    var rec;
    Store.nextSeq().then(function (seq) {
      rec = {
        id: "d" + now.getTime().toString(36) + Math.random().toString(36).slice(2, 7),
        seq: seq,
        code: makeCode(seq),
        customer: customer,
        phone: $("phone").value.trim(),
        device: device,
        faults: $("faults").value.trim(),
        notes: $("notes").value.trim(),
        receivedAt: $("receivedAt").value || todayISO(),
        createdAt: now.toISOString(),
        status: "in",
        deliveredAt: null
      };
      return Store.put(rec);
    }).then(function () {
      state.devices.push(rec);
      sugPool = null;
      resetIntake();
      go("device", rec.code);
      toast("تم الحفظ — " + rec.code);
    }).catch(function (err) {
      toast("مشكلة في الحفظ: " + (err && err.message ? err.message : "حاول تاني"));
    }).then(function () {
      btn.disabled = false;
      btn.innerHTML = btnHtml;
    });
  }

  /* ---------------- list ---------------- */
  function sortDevices() {
    state.devices.sort(function (a, b) {
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }

  function cardHtml(d) {
    var done = d.status === "delivered";
    return '<article class="dev-card' + (done ? " is-done" : "") + '" data-code="' + esc(d.code) + '">' +
      '<span class="dc-rail"></span>' +
      '<div class="dc-body">' +
        '<div class="dc-top">' +
          '<span class="dev-code">' + esc(d.code) + '</span>' +
          '<span class="badge ' + (done ? "badge-done" : "badge-in") + '">' + (done ? "تم التسليم" : "في الصيانة") + '</span>' +
        '</div>' +
        '<div class="dc-name">' + esc(d.customer) + '</div>' +
        '<div class="dc-device">' + esc(d.device) + '</div>' +
        (d.faults ? '<div class="dc-faults">' + esc(d.faults) + '</div>' : "") +
        '<div class="dc-foot">' +
          '<span>استلام ' + esc(fmtDate(d.receivedAt)) + '</span>' +
          (d.phone ? '<span dir="ltr">' + esc(d.phone) + '</span>' : "") +
        '</div>' +
      '</div>' +
      '</article>';
  }

  function matchesQuery(d, q) {
    if (!q) return true;
    var nq = norm(q);
    if (!nq) return true;
    var hay = norm(d.customer) + " " + norm(d.code) + " " + norm(d.device) + " " + norm(d.phone);
    var tokens = nq.split(" ").filter(Boolean);
    for (var i = 0; i < tokens.length; i++) {
      if (hay.indexOf(tokens[i]) === -1) return false;
    }
    return true;
  }

  function renderList() {
    var q = $("listSearch").value;
    var rows = state.devices.filter(function (d) {
      if (state.filter !== "all" && d.status !== state.filter) return false;
      return matchesQuery(d, q);
    });
    var wrap = $("deviceCards");
    wrap.innerHTML = rows.map(cardHtml).join("");
    var total = state.devices.length;
    var inCount = state.devices.filter(function (d) { return d.status !== "delivered"; }).length;
    $("listMeta").textContent = total
      ? (rows.length + " من " + total + " جهاز — " + inCount + " في الصيانة")
      : "";
    $("listCount").textContent = String(total);
    var emptyEl = $("listEmpty");
    if (total === 0) {
      emptyEl.hidden = false;
      emptyEl.querySelector(".empty-title").textContent = "لسه مفيش أجهزة";
      emptyEl.querySelector(".empty-sub").textContent = "أول جهاز تستلمه، سجّله هنا وبياخد كود وQR على طول.";
      emptyEl.querySelector("[data-go]").hidden = false;
    } else if (rows.length === 0) {
      emptyEl.hidden = false;
      emptyEl.querySelector(".empty-title").textContent = "مفيش نتايج مطابقة";
      emptyEl.querySelector(".empty-sub").textContent = "جرّب اسم تاني، أو جزء من الكود، أو رقم الموبايل.";
      emptyEl.querySelector("[data-go]").hidden = true;
    } else {
      emptyEl.hidden = true;
    }
  }

  /* ---------------- device detail ---------------- */
  function renderDevice(rec, rawCode) {
    var box = $("view-device");
    if (!rec) {
      box.innerHTML = '<div class="card" style="text-align:center">' +
        '<h2 style="font-size:17px;font-weight:700;margin-bottom:8px">مفيش جهاز بالكود ده</h2>' +
        '<p class="hint" style="margin-bottom:16px">الكود: <span dir="ltr" style="font-family:var(--mono)">' + esc(rawCode || "") + '</span></p>' +
        '<button class="btn btn-primary btn-block" type="button" data-act="to-lookup">جرّب كود تاني</button></div>';
      return;
    }
    var isDone = rec.status === "delivered";
    var rows = [
      ["اسم العميل", esc(rec.customer)],
      ["الموبايل", rec.phone ? '<a href="tel:' + esc(rec.phone) + '">' + esc(rec.phone) + '</a>' : "—"],
      ["الجهاز", esc(rec.device)],
      ["الأعطال", rec.faults ? esc(rec.faults) : "—"],
      ["ملاحظات", rec.notes ? esc(rec.notes) : "—"],
      ["تاريخ الاستلام", esc(fmtDate(rec.receivedAt))],
      ["الحالة", isDone ? "تم التسليم — " + esc(fmtDateTime(rec.deliveredAt)) : "في الصيانة"],
      ["وقت التسجيل", esc(fmtDateTime(rec.createdAt))]
    ];
    box.innerHTML =
      '<div class="tag">' +
        '<div class="tag-head">' +
          '<div class="tag-brand"><img src="assets/mark-tile.png" alt=""><span>Dr Phone</span></div>' +
          '<div class="tag-code">' + esc(rec.code) + '</div>' +
        '</div>' +
        '<div class="tag-body">' +
          '<div class="qr-box">' + qrSvg(rec.code, 186) + '</div>' +
          '<div class="tag-name">' + esc(rec.customer) + '</div>' +
          '<div class="tag-device">' + esc(rec.device) + '</div>' +
          '<div class="tag-status"><span class="badge ' + (isDone ? "badge-done" : "badge-in") + '">' +
            (isDone ? "تم التسليم" : "في الصيانة") + '</span></div>' +
        '</div>' +
        '<div class="tag-perf"></div>' +
        '<div class="tag-foot">' +
          '<span>استلام ' + esc(fmtDate(rec.receivedAt)) + '</span>' +
          '<span>' + esc(rec.phone || "بدون رقم") + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="detail-actions">' +
        '<button class="btn btn-primary" type="button" data-act="copy">نسخ الكود</button>' +
        '<button class="btn btn-ghost" type="button" data-act="print">طباعة الكود</button>' +
      '</div>' +
      '<div class="detail-rows">' +
        rows.map(function (r) {
          return '<div class="row"><div class="row-k">' + r[0] + '</div><div class="row-v">' + r[1] + '</div></div>';
        }).join("") +
      '</div>' +
      '<div class="detail-actions">' +
        '<button class="btn ' + (isDone ? "btn-ghost" : "btn-primary") + '" type="button" data-act="toggle">' +
          (isDone ? "رجّعه للصيانة" : "تم التسليم") + '</button>' +
        '<button class="btn btn-danger" type="button" data-act="delete">حذف</button>' +
      '</div>';
    if (!canPrint()) {
      var pb = box.querySelector('[data-act="print"]');
      if (pb) pb.hidden = true;
    }
    updateHero();
  }

  /* ---------------- hero ---------------- */
  function updateHero() {
    var d = new Date();
    var el = $("heroDate");
    if (el) el.textContent = "النهارده " + d.getDate() + " " + AR_MONTHS[d.getMonth()];
    var inCount = state.devices.filter(function (x) { return x.status !== "delivered"; }).length;
    var el2 = $("heroIn");
    if (el2) el2.textContent = inCount ? (inCount + " جهاز في الصيانة") : "مفيش أجهزة في الصيانة";
  }

  function canPrint() {
    if (window.AndroidBridge && typeof window.AndroidBridge.printHtml === "function") return true;
    return typeof window.print === "function";
  }

  function stickerHtml(rec) {
    return '<div class="sticker">' +
      '<div class="st-name">' + esc(rec.customer) + '</div>' +
      '<div class="st-dev">' + esc(rec.device) + '</div>' +
      qrSvg(rec.code, 300) +
      '<div class="st-code">' + esc(rec.code) + '</div>' +
      '<div class="st-meta">استلام: ' + esc(fmtDate(rec.receivedAt)) + (rec.phone ? " — " + esc(rec.phone) : "") + '</div>' +
      (rec.faults ? '<div class="st-fault">' + esc(rec.faults) + '</div>' : "") +
      '</div>';
  }

  function printDevice(rec) {
    if (!rec) return;
    var inner = stickerHtml(rec);
    if (window.AndroidBridge && typeof window.AndroidBridge.printHtml === "function") {
      var doc = "<!DOCTYPE html><html dir=\"rtl\"><head><meta charset=\"utf-8\">" +
        "<style>body{margin:0;padding:6mm;font-family:Tahoma,Arial,sans-serif;color:#000}" +
        ".sticker{width:70mm;border:1.4px dashed #333;border-radius:3mm;padding:4mm;text-align:center}" +
        ".st-name{font-size:12pt;font-weight:800;margin-bottom:1mm}" +
        ".st-dev{font-size:10pt;margin-bottom:2mm}" +
        "svg{width:42mm;height:42mm;display:block;margin:0 auto}" +
        ".st-code{font-family:monospace;font-size:13pt;font-weight:800;letter-spacing:1mm;margin-top:1mm}" +
        ".st-meta{font-size:8pt;margin-top:1.5mm;color:#333}" +
        ".st-fault{font-size:8.5pt;margin-top:1.5mm;border-top:1px solid #999;padding-top:1.5mm}" +
        "</style></head><body>" + inner + "</body></html>";
      try { window.AndroidBridge.printHtml(doc); toast("فتح نافذة الطباعة"); }
      catch (e) { toast("الطباعة مش متاحة"); }
      return;
    }
    if (typeof window.print !== "function") { toast("الطباعة متاحة من المتصفح بس"); return; }
    var area = $("printArea");
    area.innerHTML = inner;
    area.setAttribute("aria-hidden", "false");
    setTimeout(function () {
      window.print();
      setTimeout(function () { area.setAttribute("aria-hidden", "true"); }, 400);
    }, 60);
  }

  /* ---------------- lookup + scan ---------------- */
  function renderRecent() {
    var recent = state.devices.slice(0, 4);
    $("recentWrap").hidden = recent.length === 0;
    $("recentCards").innerHTML = recent.map(cardHtml).join("");
  }

  function doLookup() {
    var input = $("lookupInput");
    var raw = input.value;
    var rec = findByCodeInput(raw);
    if (!rec) {
      $("err-lookup").hidden = false;
      input.focus();
      return;
    }
    $("err-lookup").hidden = true;
    input.value = "";
    go("device", rec.code);
  }

  var scan = { stream: null, timer: null, detector: null, active: false };

  function scanSupported() {
    return ("BarcodeDetector" in window) && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
  }

  function stopScan() {
    scan.active = false;
    if (scan.timer) { clearInterval(scan.timer); scan.timer = null; }
    if (scan.stream) {
      scan.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
      scan.stream = null;
    }
    var v = $("scanVideo");
    if (v) v.srcObject = null;
    $("scanOverlay").hidden = true;
  }

  function startScan() {
    if (!scanSupported()) return;
    var overlay = $("scanOverlay"), video = $("scanVideo"), msg = $("scanMsg");
    overlay.hidden = false;
    msg.textContent = "بنجهّز الكاميرا...";
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(function (stream) {
        scan.stream = stream;
        scan.active = true;
        video.srcObject = stream;
        video.setAttribute("playsinline", "");
        return video.play();
      })
      .then(function () {
        var formats = (window.BarcodeDetector && BarcodeDetector.getSupportedFormats)
          ? BarcodeDetector.getSupportedFormats() : Promise.resolve([]);
        return formats.then(function (list) {
          if (list && list.indexOf("qr_code") === -1) throw new Error("no-qr");
          scan.detector = new BarcodeDetector({ formats: ["qr_code"] });
        });
      })
      .then(function () {
        msg.textContent = "وجّه الكاميرا على كود الجهاز";
        scan.timer = setInterval(function () {
          if (!scan.active || !scan.detector || video.readyState < 2) return;
          scan.detector.detect(video).then(function (codes) {
            if (!codes || !codes.length) return;
            var text = codes[0].rawValue || "";
            stopScan();
            var rec = findByCodeInput(text);
            if (rec) { go("device", rec.code); }
            else { $("lookupInput").value = text; $("err-lookup").hidden = false; toast("الكود مش موجود عندك"); }
          }).catch(function () {});
        }, 320);
      })
      .catch(function (err) {
        stopScan();
        toast("مش قادر أفتح الكاميرا: " + (err && err.name === "NotAllowedError" ? "الصلاحية مرفوضة" : "حاول تاني"));
      });
  }

  /* ---------------- events ---------------- */
  function wire() {
    // تبويبات وأزرار التنقل
    document.addEventListener("click", function (ev) {
      var goBtn = ev.target.closest("[data-go]");
      if (goBtn) { go(goBtn.getAttribute("data-go")); return; }
      var card = ev.target.closest(".dev-card");
      if (card) { go("device", card.getAttribute("data-code")); return; }
    });

    $("btnHome").addEventListener("click", function () { go("intake"); });

    // الفورم
    $("intakeForm").addEventListener("submit", saveDevice);
    var chips = $("faultChips");
    chips.addEventListener("click", function (ev) {
      var b = ev.target.closest(".chip");
      if (b) toggleFault(b.getAttribute("data-fault"));
    });
    $("faults").addEventListener("input", syncChips);

    // autocomplete
    var dev = $("device");
    dev.addEventListener("input", renderSuggest);
    dev.addEventListener("focus", function () { if (dev.value) renderSuggest(); });
    dev.addEventListener("keydown", function (ev) {
      var open = !$("deviceList").hidden;
      if (ev.key === "ArrowDown" && open) { ev.preventDefault(); moveSuggest(1); }
      else if (ev.key === "ArrowUp" && open) { ev.preventDefault(); moveSuggest(-1); }
      else if (ev.key === "Enter" && open && state.sugIndex >= 0) { ev.preventDefault(); pickSuggest(state.sugIndex); }
      else if (ev.key === "Escape" && open) { closeSuggest(); }
    });
    dev.addEventListener("blur", function () { setTimeout(closeSuggest, 160); });
    $("deviceList").addEventListener("mousedown", function (ev) {
      var li = ev.target.closest(".combo-item");
      if (!li) return;
      ev.preventDefault();
      pickSuggest(Number(li.getAttribute("data-i")));
    });

    // قائمة الأجهزة
    $("listSearch").addEventListener("input", function () { renderList(); });
    $("statusFilter").addEventListener("click", function (ev) {
      var b = ev.target.closest(".seg");
      if (!b) return;
      state.filter = b.getAttribute("data-status");
      var all = $("statusFilter").querySelectorAll(".seg");
      for (var i = 0; i < all.length; i++) all[i].classList.toggle("is-on", all[i] === b);
      renderList();
    });

    // البحث بالكود
    $("btnLookup").addEventListener("click", doLookup);
    $("lookupInput").addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); doLookup(); }
    });
    $("lookupInput").addEventListener("input", function () { $("err-lookup").hidden = true; });
    $("btnScan").addEventListener("click", startScan);
    $("btnScanCancel").addEventListener("click", stopScan);

    // صفحة الجهاز
    $("view-device").addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-act]");
      if (!b) return;
      var act = b.getAttribute("data-act");
      var rec = state.current;
      if (act === "to-lookup") { go("lookup"); return; }
      if (!rec) return;
      if (act === "copy") {
        copyText(rec.code).then(function (ok) {
          toast(ok ? "تم نسخ الكود " + rec.code : "انسخ الكود يدوي: " + rec.code);
        });
      } else if (act === "print") {
        printDevice(rec);
      } else if (act === "toggle") {
        rec.status = rec.status === "delivered" ? "in" : "delivered";
        rec.deliveredAt = rec.status === "delivered" ? new Date().toISOString() : null;
        Store.put(rec).then(function () {
          renderDevice(rec, rec.code);
          toast(rec.status === "delivered" ? "تم تسجيل التسليم" : "رجّعنا الجهاز للصيانة");
        }).catch(function () { toast("مش قادر أحفظ التغيير"); });
      } else if (act === "delete") {
        askConfirm({
          title: "حذف الجهاز؟",
          body: rec.code + " — " + rec.customer + ". الحذف نهائي.",
          ok: "احذف", cancel: "إلغاء", danger: true
        }).then(function (yes) {
          if (!yes) return;
          Store.remove(rec.id).then(function () {
            state.devices = state.devices.filter(function (d) { return d.id !== rec.id; });
            sugPool = null;
            toast("تم الحذف");
            go("list");
          }).catch(function () { toast("مش قادر أحذف"); });
        });
      }
    });

    window.addEventListener("hashchange", render);
  }

  /* ---------------- boot ---------------- */
  function boot() {
    if (!CFG.shopName) CFG.shopName = "استلام الأجهزة";
    // المانيفست بيتضاف بس لما يفتح من لينك (http/https) — من file:// المتصفح بيرفضه
    if (/^https?:$/.test(location.protocol) && !document.querySelector('link[rel="manifest"]')) {
      var mf = document.createElement("link");
      mf.rel = "manifest";
      mf.href = "manifest.webmanifest";
      document.head.appendChild(mf);
    }
    $("receivedAt").value = todayISO();
    syncChips();
    wire();
    startSplash();

    Store.init().then(function () { return Store.getAll(); }).then(function (rows) {
      state.devices = rows || [];
      sortDevices();
      buildSugPool();
      if (!location.hash) location.hash = "#/intake";
      render();
      if (scanSupported()) { $("btnScan").hidden = false; }
      else if (/iPhone|iPad|iPod/.test(navigator.userAgent)) { $("scanNote").hidden = false; }
      if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
        navigator.serviceWorker.register("sw.js").catch(function () {});
      }
    }).catch(function (err) {
      toast("مشكلة في التخزين: " + (err && err.message ? err.message : "غير معروف"));
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
