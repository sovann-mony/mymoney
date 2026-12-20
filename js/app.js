// ============================================================
// MyMoney — app (router, screens, actions)
// Text via Prefs.t() (English / Khmer); colours via CSS variables (light / dark).
// ============================================================

window.App = (function () {
  const $ = (id) => document.getElementById(id);
  const screenEl = $("screen");
  const titleEl = $("screenTitle");
  const addBtn = $("addBtn");
  const tabbar = $("tabbar");
  const T = (k, v) => window.Prefs.t(k, v);

  const now0 = new Date();
  const state = {
    user: null, currency: "USD", rate: 4100, profile: null, profileName: "", inited: false,
    reportRange: "month", txnFilter: "all",
    budgetMonth: new Date(now0.getFullYear(), now0.getMonth(), 1)
  };

  // ---------- helpers ----------
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // cur = currency of the amount (defaults to the base currency)
  function money(n, signed = false, cur) {
    const v = Number(n || 0);
    const c = cur || state.currency;
    const a = Math.abs(v);
    const s = c === "KHR"
      ? Math.round(a).toLocaleString("en-US") + " ៛"
      : "$" + a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (signed) return (v >= 0 ? "+" : "-") + s;
    return (v < 0 ? "-" : "") + s;
  }
  // convert an amount in currency `cur` into the base currency
  function toBase(n, cur) {
    const v = Number(n || 0);
    const c = cur || "USD", base = state.currency, r = Number(state.rate) || 4100;
    if (c === base) return v;
    if (c === "USD" && base === "KHR") return v * r;
    if (c === "KHR" && base === "USD") return v / r;
    return v;
  }
  // ---------- profile photo ----------
  function avatarSrc() {
    if (state.profile && state.profile.avatar_url) return state.profile.avatar_url;
    const u = window.TG && window.TG.tg && window.TG.tg.initDataUnsafe && window.TG.tg.initDataUnsafe.user;
    return (u && u.photo_url) || null;
  }
  function paintAvatar(el) {
    if (!el) return;
    const initial = esc((state.profileName || "?").trim().charAt(0).toUpperCase());
    const src = avatarSrc();
    if (!src) { el.innerHTML = initial; return; }
    el.innerHTML = `<img alt="" src="${esc(src)}" style="width:100%;height:100%;max-width:100%;object-fit:cover;border-radius:50%;display:block">`;
    el.firstChild.onerror = () => { el.innerHTML = initial; };
  }
  // centre-crop to a square and shrink, so the photo is small enough to keep on the profile row
  function shrinkPhoto(file, size) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const s = Math.min(img.naturalWidth, img.naturalHeight);
        const c = document.createElement("canvas"); c.width = c.height = size;
        c.getContext("2d").drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(T("s.photoBad"))); };
      img.src = url;
    });
  }

  // base-currency amount shown in the other currency
  const altCur = () => (state.currency === "KHR" ? "USD" : "KHR");
  function fromBase(v, cur) {
    const r = Number(state.rate) || 4100, base = state.currency;
    if (cur === base) return v;
    return cur === "KHR" ? v * r : v / r;
  }
  // sum a list per currency: [{amt, cur}] -> {USD, KHR, base}
  function sumByCur(items) {
    const o = { USD: 0, KHR: 0, base: 0 };
    items.forEach(({ amt, cur }) => { const c = cur === "KHR" ? "KHR" : "USD"; o[c] += amt; o.base += toBase(amt, c); });
    return o;
  }
  const altLine = (baseV) => "≈ " + money(fromBase(baseV, altCur()), false, altCur());
  const splitChips = (o, abs) => ["USD", "KHR"].filter((c) => o[c])
    .map((c) => `<span>${c} ${esc(money(abs ? Math.abs(o[c]) : o[c], false, c))}</span>`).join("");
  const tCur = (t) => (t.account && t.account.currency) || "USD";
  const tBase = (t) => toBase(t.amount, tCur(t));
  const accLabel = (a) => `${a.name} (${a.currency || "USD"})`;
  const curOpts = (sel) => ["USD", "KHR"].map((c) => `<option value="${c}"${c === sel ? " selected" : ""}>${c === "KHR" ? "KHR ៛" : "USD $"}</option>`).join("");

  const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  // Dates: built-in Khmer month/weekday names (browser Khmer locale support is patchy, esp. in Telegram).
  const KM_M = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];
  const KM_D = ["អាទិត្យ", "ច័ន្ទ", "អង្គារ", "ពុធ", "ព្រហស្បតិ៍", "សុក្រ", "សៅរ៍"];
  const EN_FMT = {
    md: { month: "short", day: "numeric" }, wmd: { weekday: "short", month: "short", day: "numeric" },
    m: { month: "long" }, ms: { month: "short" }, my: { month: "long", year: "numeric" }, msy: { month: "short", year: "numeric" }
  };
  function fmtD(d, kind) {
    if (window.Prefs.lang === "km") {
      const m = KM_M[d.getMonth()], day = d.getDate(), y = d.getFullYear();
      if (kind === "wmd") return `${KM_D[d.getDay()]} ${day} ${m}`;
      if (kind === "m" || kind === "ms") return m;
      if (kind === "my" || kind === "msy") return `${m} ${y}`;
      return `${day} ${m}`;
    }
    return d.toLocaleDateString("en-US", EN_FMT[kind] || EN_FMT.md);
  }
  const fmtDate = (iso, kind) => fmtD(new Date(iso + "T00:00:00"), kind || "md");
  const fmtMonth = (d, withYear) => fmtD(d, withYear ? "my" : "m");
  const catLabel = (c) => window.Prefs.catName(c && c.name ? c.name : "") || T("c.uncategorized");

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2400);
  }

  const spinner = () => { screenEl.innerHTML = '<div class="spinner"></div>'; };
  const catColor = (c) => (c && c.color) || "#6B7280";
  const tint = (hex) => (String(hex).startsWith("#") ? hex + "22" : "var(--track)");

  // ---------- icons (match the mockup) ----------
  const P = {
    food: '<path d="M3 8h18l-1.5 11H4.5L3 8Z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',
    transport: '<path d="M5 16V11l2-5h10l2 5v5"/><path d="M4 16h16v2H4z"/><circle cx="8" cy="13" r="1"/><circle cx="16" cy="13" r="1"/>',
    shopping: '<path d="M6 7h12l-1 13H7L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
    bills: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/>',
    health: '<path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10Z"/>',
    fun: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 21h6M12 17v4"/>',
    income: '<path d="M12 5v14M5 12l7 7 7-7"/>',
    expense: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    bank: '<path d="M3 10 12 4l9 6"/><path d="M5 10v9h14v-9M3 19h18"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9.5h18"/>',
    cash: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.5"/>',
    ewallet: '<rect x="6" y="3" width="12" height="18" rx="2.5"/><path d="M11 18h2"/>',
    transfer: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
    calendar: '<path d="M8 2v3M16 2v3M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/>',
    trash: '<path d="M4 7h16M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M6 7l1 13h10l1-13"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>'
  };
  const svg = (k, size = 19, sw = 1.8) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k]}</svg>`;
  const CAT_ICON = { salary: "income", food: "food", transport: "transport", shopping: "shopping", bills: "bills", health: "health", fun: "fun" };

  function catIcon(cat, fallbackName, isIncome) {
    const color = isIncome ? "#15A26B" : catColor(cat);
    const key = cat && CAT_ICON[String(cat.name || "").trim().toLowerCase()];
    const inner = key ? svg(key) : (isIncome && !cat ? svg("income") : esc(String((cat && cat.name) || fallbackName || "?").trim().charAt(0).toUpperCase()));
    return `<div class="ic" style="background:${tint(color)};color:${color}">${inner}</div>`;
  }
  function accountIcon(type, negative) {
    const map = { bank: ["bank", "var(--green-soft)", "var(--green)"], card: ["card", "var(--red-soft)", "var(--red)"],
      cash: ["cash", "var(--amber-soft)", "var(--amber-ink)"], ewallet: ["ewallet", "var(--accent-soft)", "var(--accent)"] };
    const m = map[type] || map.bank;
    const bg = negative ? "var(--red-soft)" : m[1], fg = negative ? "var(--red)" : m[2];
    return `<div class="ic" style="background:${bg};color:${fg}">${svg(m[0])}</div>`;
  }
  const delBtn = (attr, id) => `<button class="del" ${attr}="${esc(id)}" aria-label="${esc(T("c.delete"))}">${svg("trash", 16)}</button>`;
  const secHead = (title, href, linkText) =>
    `<div class="sec-head"><span class="sec-title">${esc(title)}</span>${href ? `<a class="link" href="${href}">${esc(linkText)}</a>` : ""}</div>`;

  // ---------- modal ----------
  const modalRoot = $("modalRoot");
  const modalEl = $("modal");
  function openModal(html) { modalEl.innerHTML = html; modalRoot.classList.remove("hidden"); }
  function closeModal() { modalRoot.classList.add("hidden"); modalEl.innerHTML = ""; }
  $("modalBackdrop").addEventListener("click", closeModal);

  // records shown on screen, so a tap can open them for editing
  const REC = new Map();
  const editAttr = (kind, r) => { REC.set(kind + ":" + r.id, r); return ` data-edit="${kind}:${esc(r.id)}"`; };
  const isRec = (x) => x && typeof x === "object" && x.id && !(x instanceof Event);
  screenEl.addEventListener("click", (ev) => {
    if (ev.target.closest("button, a, input, select")) return;
    const el = ev.target.closest("[data-edit]");
    if (!el) return;
    const key = el.getAttribute("data-edit"), rec = REC.get(key);
    if (!rec) return;
    const kind = key.split(":")[0];
    ({ txn: modalTransaction, acc: modalAccount, goal: modalGoal, bill: modalBill, debt: modalDebt })[kind](rec);
  });

  function optionList(items, valueKey, labelFn, selected) {
    return items.map((i) => `<option value="${esc(i[valueKey])}"${i[valueKey] === selected ? " selected" : ""}>${esc(labelFn(i))}</option>`).join("");
  }
  const modalActions = (saveKey = "c.add") =>
    `<div class="modal-actions"><button class="btn-cancel" id="mCancel">${esc(T("c.cancel"))}</button><button class="btn-primary" id="mSave">${esc(T(saveKey))}</button></div>`;
  function fieldRow(id, label, type = "text", value = "", extra = "") {
    return `<div class="field"><label for="${id}">${esc(label)}</label><input id="${id}" type="${type}" value="${esc(value)}" ${extra}></div>`;
  }

  // ---------- routing ----------
  const ROUTES = {
    dashboard: { title: "scr.dashboard", tab: "dashboard", add: "transaction", render: renderDashboard },
    accounts: { title: "scr.accounts", tab: "accounts", add: "account", render: renderAccounts },
    transactions: { title: "scr.transactions", tab: "transactions", add: "transaction", render: renderTransactions },
    budgets: { title: "scr.budgets", tab: "budgets", add: null, render: renderBudgets },
    goals: { title: "scr.goals", tab: "goals", add: "goal", render: renderGoals },
    bills: { title: "scr.bills", tab: "more", add: "bill", render: renderBills },
    debts: { title: "scr.debts", tab: "more", add: "debt", render: renderDebts },
    reports: { title: "scr.reports", tab: "more", add: null, render: renderReports },
    settings: { title: "scr.settings", tab: "more", add: null, render: renderSettings },
    more: { title: "scr.more", tab: "more", add: null, render: renderMore }
  };

  function currentRoute() {
    const key = (location.hash.replace("#/", "") || "dashboard").split("?")[0];
    return ROUTES[key] ? key : "dashboard";
  }

  function renderHeader(key) {
    const r = ROUTES[key];
    const isHome = key === "dashboard";
    $("greet").classList.toggle("hidden", !isHome);
    titleEl.classList.toggle("hidden", isHome);
    titleEl.textContent = T(r.title);
    $("bellBtn").classList.toggle("hidden", !isHome);
    $("bellBtn").setAttribute("aria-label", T("d.notifications"));
    $("monthNav").classList.toggle("hidden", key !== "budgets");
    if (isHome) {
      const h = new Date().getHours();
      $("greetHello").textContent = T(h < 12 ? "greet.morning" : h < 18 ? "greet.afternoon" : "greet.evening");
      $("greetName").textContent = state.profileName;
      paintAvatar($("greetAvatar"));
    }
    if (key === "budgets") $("monthLabel").textContent = fmtMonth(state.budgetMonth, state.budgetMonth.getFullYear() !== new Date().getFullYear());
    if (r.add) { addBtn.style.display = "flex"; addBtn.onclick = () => openAdd(r.add); }
    else addBtn.style.display = "none";
    [...tabbar.querySelectorAll("a")].forEach((a) => a.classList.toggle("active", a.dataset.tab === r.tab));
  }

  async function route() {
    const key = currentRoute();
    if (window.TG) window.TG.syncBackButton(key);
    renderHeader(key);
    spinner();
    try {
      await ROUTES[key].render();
    } catch (err) {
      screenEl.innerHTML = `<div class="empty">${esc(T("c.couldntLoad"))}<br><small>${esc(err.message || err)}</small></div>`;
    }
  }

  function openAdd(kind) {
    if (kind === "transaction") modalTransaction();
    else if (kind === "account") modalAccount();
    else if (kind === "goal") modalGoal();
    else if (kind === "bill") modalBill();
    else if (kind === "debt") modalDebt();
  }

  // ========================================================
  // SCREENS
  // ========================================================

  async function renderDashboard() {
    const now = new Date();
    const period = window.API.monthStart();
    const sixIso = isoDay(new Date(now.getFullYear(), now.getMonth() - 5, 1));
    const lastIso = isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const [accounts, txns6, budgets, bills, goals] = await Promise.all([
      window.API.listAccounts(),
      window.API.listTransactions({ from: sixIso, limit: 5000 }),
      window.API.listBudgets(period),
      window.API.listBills(),
      window.API.listGoals()
    ]);
    const txns = txns6.filter((t) => t.occurred_on >= period);
    const lastM = txns6.filter((t) => t.occurred_on >= lastIso && t.occurred_on < period);
    const recent = txns6.slice(0, 4);

    const upcoming = bills.map((b) => ({ b, i: billDueInfo(b) }))
      .filter((x) => !x.i.postedThisMonth && x.i.diffDays <= 7)
      .sort((a, b) => a.i.diffDays - b.i.diffDays).slice(0, 3);
    $("bellDot").classList.toggle("hidden", upcoming.length === 0);

    // ---- totals ----
    const nw = sumByCur(accounts.map((a) => ({ amt: Number(a.balance), cur: a.currency })));
    const netWorth = nw.base;
    const sumIn = (list) => list.filter((t) => t.amount > 0).reduce((s, t) => s + tBase(t), 0);
    const sumOut = (list) => list.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(tBase(t)), 0);
    const income = sumIn(txns), spending = sumOut(txns);
    const lastIncome = sumIn(lastM), lastSpending = sumOut(lastM);
    const flow = income - spending;
    const prev = netWorth - flow;
    let change = "";
    if (txns.length && Math.abs(prev) > 0.005) {
      const pct = (flow / Math.abs(prev)) * 100;
      change = `<span class="chg">${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct).toFixed(1)}%</span><span>${esc(T("d.vsLastMonth"))}</span>`;
    }
    // trend pill vs last month; goodUp = whether an increase is good
    const trend = (cur, last, goodUp) => {
      if (!(last > 0)) return `<div class="trend muted">${esc(T("d.noLastMonth"))}</div>`;
      const pct = ((cur - last) / last) * 100;
      const up = pct >= 0, good = up === goodUp;
      return `<div class="trend ${good ? "good" : "bad"}">${up ? "▲" : "▼"} ${Math.abs(pct).toFixed(0)}% <span class="muted">${esc(T("d.vsLastMonth"))}</span></div>`;
    };

    // ---- account cards ----
    const accCards = accounts.map((a) => {
      const neg = Number(a.balance) < 0;
      return `<div class="acc-card t-${esc(a.type || "bank")}${neg ? " neg" : ""}"${editAttr("acc", a)}>
        <div class="acc-top"><span class="acc-ic">${svg(a.type === "card" ? "card" : a.type === "cash" ? "cash" : a.type === "ewallet" ? "ewallet" : "bank", 18)}</span><span class="acc-cur">${esc(a.currency || "USD")}</span></div>
        <div class="acc-name">${esc(a.name)}</div>
        <div class="acc-bal">${money(a.balance, false, a.currency)}</div>
        <div class="acc-type">${esc(T("a.type." + (a.type || "bank")))}${a.due_day ? " · " + esc(T("c.dueDay", { x: a.due_day })) : ""}</div>
      </div>`;
    }).join("") + `<button class="acc-card acc-add" id="dashAddAcc">${svg("plus", 22, 2)}<span>${esc(T("a.addAccount").replace(/^\+\s*/, ""))}</span></button>`;

    // ---- quick actions ----
    const qa = [["qaExpense", "expense", "d.qa.expense", "var(--red-soft)", "var(--red)"],
      ["qaIncome", "income", "d.qa.income", "var(--green-soft)", "var(--green)"],
      ["qaTransfer", "transfer", "d.qa.transfer", "var(--accent-soft)", "var(--accent)"],
      ["qaGoal", "check", "d.qa.goal", "var(--amber-soft)", "var(--amber-ink)"]]
      .map(([id, ic, l, bg, fg]) => `<button class="qa" id="${id}"><span class="qa-ic" style="background:${bg};color:${fg}">${svg(ic, 20, 1.9)}</span><span>${esc(T(l))}</span></button>`).join("");

    // ---- spending by category (ring donut) ----
    const byCat = {};
    txns.filter((t) => t.amount < 0).forEach((t) => {
      const k = t.category_id || "none";
      if (!byCat[k]) byCat[k] = { name: catLabel(t.category), color: t.category ? t.category.color : "#6B7280", amt: 0 };
      byCat[k].amt += Math.abs(tBase(t));
    });
    let segs = Object.values(byCat).sort((a, b) => b.amt - a.amt);
    if (segs.length > 5) {
      const rest = segs.slice(4).reduce((s, g) => s + g.amt, 0);
      segs = segs.slice(0, 4).concat([{ name: T("d.other"), color: "#9AA1B2", amt: rest }]);
    }
    const R = 52, CIRC = 2 * Math.PI * R;
    let off = 0;
    const ring = spending > 0 ? segs.map((g) => {
      const len = (g.amt / spending) * CIRC;
      const gap = segs.length > 1 ? Math.min(3, len * 0.3) : 0;
      const el = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${g.color}" stroke-width="16" stroke-dasharray="${Math.max(len - gap, 0.1).toFixed(2)} ${CIRC.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"/>`;
      off += len; return el;
    }).join("") : "";
    const donutCard = `<div class="card">
      <div class="row-between" style="margin-bottom:12px"><span class="card-title">${esc(T("d.byCat"))}</span><a class="link" href="#/reports">${esc(T("c.viewAll"))}</a></div>
      ${spending > 0 ? `<div class="donut-wrap">
        <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="${esc(T("d.byCat"))}">
          <circle cx="70" cy="70" r="${R}" fill="none" style="stroke:var(--track)" stroke-width="16"/>${ring}
          <text x="70" y="64" text-anchor="middle" font-size="10.5" style="fill:var(--muted)">${esc(T("d.spent"))}</text>
          <text x="70" y="82" text-anchor="middle" font-size="${money(spending).length > 9 ? 12 : 14.5}" font-weight="700" style="fill:var(--ink)">${money(spending)}</text>
        </svg>
        <div class="legend">${segs.map((g) => `<div class="lg"><span class="dot" style="background:${g.color}"></span><span class="lg-n">${esc(g.name)}</span><b>${Math.round(g.amt / spending * 100)}%</b></div>`).join("")}</div>
      </div>` : `<div class="empty" style="padding:18px 0">${esc(T("r.noSpending"))}</div>`}
    </div>`;

    // ---- 6-month income vs spending ----
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: fmtD(d, "ms"), inc: 0, exp: 0, cur: i === 0 });
    }
    txns6.forEach((t) => {
      const mm = months.find((x) => x.key === t.occurred_on.slice(0, 7));
      if (!mm) return;
      if (t.amount > 0) mm.inc += tBase(t); else mm.exp += Math.abs(tBase(t));
    });
    const maxV = Math.max(1, ...months.map((x) => Math.max(x.inc, x.exp)));
    const gw = 300 / 6, baseY = 112, maxH = 92;
    const bars = months.map((mm, i) => {
      const x = 10 + i * gw + gw / 2;
      const ih = mm.inc ? Math.max(2, (mm.inc / maxV) * maxH) : 0, eh = mm.exp ? Math.max(2, (mm.exp / maxV) * maxH) : 0;
      const op = mm.cur ? "1" : ".55";
      return `<rect x="${(x - 13).toFixed(1)}" y="${(baseY - ih).toFixed(1)}" width="11" height="${ih.toFixed(1)}" rx="3" style="fill:var(--green);opacity:${op}"><title>${esc(mm.label)}: +${money(mm.inc)}</title></rect>
        <rect x="${(x + 2).toFixed(1)}" y="${(baseY - eh).toFixed(1)}" width="11" height="${eh.toFixed(1)}" rx="3" style="fill:var(--red);opacity:${op}"><title>${esc(mm.label)}: -${money(mm.exp)}</title></rect>
        <text x="${x.toFixed(1)}" y="128" text-anchor="middle" font-size="10" font-weight="${mm.cur ? 700 : 400}" style="fill:${mm.cur ? "var(--ink)" : "var(--muted)"}">${esc(mm.label)}</text>`;
    }).join("");
    const trendCard = `<div class="card">
      <div class="row-between" style="margin-bottom:6px"><span class="card-title">${esc(T("d.sixMonths"))}</span>
        <span class="lg-inline"><span><span class="dot" style="background:var(--green)"></span>${esc(T("t.income"))}</span><span><span class="dot" style="background:var(--red)"></span>${esc(T("t.expense"))}</span></span></div>
      <svg viewBox="0 0 320 134" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(T("d.sixMonths"))}">
        <line x1="10" y1="${baseY}" x2="310" y2="${baseY}" style="stroke:var(--line)" stroke-width="1"/>${bars}
      </svg>
      <div class="net-row"><span class="muted">${esc(T("d.netThisMonth"))}</span><b class="${flow >= 0 ? "pos" : "danger"}">${money(flow, true)}</b></div>
    </div>`;

    // ---- budget rings ----
    const spentByCat = {};
    txns.filter((t) => t.amount < 0 && t.category_id).forEach((t) => { spentByCat[t.category_id] = (spentByCat[t.category_id] || 0) + Math.abs(tBase(t)); });
    const topBudgets = budgets.filter((b) => Number(b.amount) > 0)
      .map((b) => ({ ...b, spent: spentByCat[b.category_id] || 0 }))
      .sort((a, b) => b.spent / b.amount - a.spent / a.amount).slice(0, 4);
    const r2 = 24, c2 = 2 * Math.PI * r2;
    const budgetCard = topBudgets.length ? `<div class="card">
      <div class="row-between" style="margin-bottom:12px"><span class="card-title">${esc(T("d.budget"))}</span><a class="link" href="#/budgets">${esc(T("c.viewAll"))}</a></div>
      <div class="rings">${topBudgets.map((b) => {
        const pct = b.spent / Number(b.amount), p = Math.min(pct, 1);
        const col = pct >= 1 ? "var(--red)" : pct >= 0.85 ? "var(--amber)" : catColor(b.category);
        return `<div class="ring-item"><svg width="62" height="62" viewBox="0 0 62 62">
            <circle cx="31" cy="31" r="${r2}" fill="none" style="stroke:var(--track)" stroke-width="7"/>
            <circle cx="31" cy="31" r="${r2}" fill="none" style="stroke:${col}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(c2 * p).toFixed(1)} ${c2.toFixed(1)}" transform="rotate(-90 31 31)"/>
            <text x="31" y="35" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--ink)">${Math.round(pct * 100)}%</text></svg>
          <div class="ring-n">${esc(catLabel(b.category))}</div><div class="ring-s ${pct >= 1 ? "danger" : "muted"}">${esc(money(Math.max(Number(b.amount) - b.spent, 0)))} ${esc(T("d.left"))}</div></div>`;
      }).join("")}</div>
    </div>` : `<div class="card"><div class="row-between"><span class="card-title">${esc(T("d.budget"))}</span><a class="link" href="#/budgets">${esc(T("d.setBudgets"))}</a></div></div>`;

    // ---- goals + bills ----
    const topGoals = goals.slice().sort((a, b) => (b.saved_amount / b.target_amount) - (a.saved_amount / a.target_amount)).slice(0, 3);
    const goalsCard = topGoals.length ? `${secHead(T("d.goals"), "#/goals", T("c.viewAll"))}<div class="card">${topGoals.map((g) => {
      const p = Math.min(1, Number(g.saved_amount) / (Number(g.target_amount) || 1));
      return `<div class="bar"${editAttr("goal", g)}><div class="bar-top"><span>${esc(g.name)}</span><span class="muted">${money(g.saved_amount)} / ${money(g.target_amount)}</span></div>
        <div class="track"><div class="fill" style="width:${(p * 100).toFixed(1)}%;background:${g.color || "var(--accent)"}"></div></div></div>`;
    }).join("")}</div>` : "";
    const billsCard = upcoming.length ? `${secHead(T("d.upcoming"), "#/bills", T("c.allBills"))}
      <div class="list">${upcoming.map(({ b, i }) => `
        <div class="item"${editAttr("bill", b)}><div class="ic" style="background:${i.cls === "r" ? "var(--red-soft)" : "var(--amber-soft)"};color:${i.cls === "r" ? "var(--red)" : "var(--amber-ink)"}">${svg("calendar")}</div>
          <div class="mid"><div class="t">${esc(b.name)}</div><div class="s">${esc(T("bl.due", { x: i.dueLabel }))}</div></div>
          <div class="amt">${money(b.amount)}</div><span class="badge ${i.cls}" style="margin-left:4px">${esc(i.status)}</span>
        </div>`).join("")}</div>` : "";

    screenEl.innerHTML = `
      <div class="hero">
        <div class="l">${esc(T("d.netWorth"))}</div>
        <div class="v">${money(netWorth)}</div>
        <div class="alt">${esc(altLine(netWorth))}</div>
        ${nw.USD && nw.KHR ? `<div class="split">${splitChips(nw)}</div>` : ""}
        ${change ? `<div class="d">${change}</div>` : ""}
      </div>

      <div class="acc-strip">${accCards}</div>
      <div class="qa-row">${qa}</div>

      <div class="stat-grid">
        <div class="stat"><div class="l">${esc(T("d.income"))}</div><div class="v pos">${money(income, true)}</div>${trend(income, lastIncome, true)}</div>
        <div class="stat"><div class="l">${esc(T("d.spending"))}</div><div class="v">${money(spending)}</div>${trend(spending, lastSpending, false)}</div>
      </div>

      <div class="dash-stack">${donutCard}${trendCard}${budgetCard}</div>
      ${goalsCard}
      ${billsCard}

      ${secHead(T("d.recent"), "#/transactions", T("c.seeAll"))}
      ${recent.length ? `<div class="list">${recent.map((t) => txnItem(t, true)).join("")}</div>` : `<div class="empty">${esc(T("d.noTxns"))}</div>`}
    `;
    $("dashAddAcc").onclick = () => modalAccount();
    $("qaExpense").onclick = () => modalTransaction(null, "expense");
    $("qaIncome").onclick = () => modalTransaction(null, "income");
    $("qaTransfer").onclick = () => modalTransfer();
    $("qaGoal").onclick = () => modalGoal();
    bindDeletes();
  }

  function budgetBar(b) {
    const amt = Number(b.amount), spent = Number(b.spent || 0);
    const pct = amt > 0 ? Math.round((spent / amt) * 100) : 0;
    const color = pct >= 100 ? "var(--red)" : pct >= 85 ? "var(--amber)" : catColor(b.category);
    return `<div class="bar">
      <div class="bar-top"><span><span class="dot" style="background:${catColor(b.category)}"></span>${esc(catLabel(b.category))}</span>
      <span class="${pct >= 85 ? "danger" : "muted"}">${money(spent)} / ${money(amt)}</span></div>
      <div class="track"><div class="fill" style="width:${Math.min(pct, 100)}%;background:${color}"></div></div>
    </div>`;
  }

  function txnItem(t, withDate) {
    const inc = Number(t.amount) >= 0;
    const parts = [catLabel(t.category), t.account ? t.account.name : T("c.none")];
    if (withDate) parts.push(fmtDate(t.occurred_on));
    return `<div class="item"${editAttr("txn", t)}>
      ${catIcon(t.category, t.name, inc)}
      <div class="mid"><div class="t">${esc(t.name)}</div><div class="s">${esc(parts.join(" · "))}</div></div>
      <div class="amt ${inc ? "pos" : ""}">${money(t.amount, true, tCur(t))}</div>
      ${delBtn("data-del-txn", t.id)}
    </div>`;
  }

  async function renderAccounts() {
    const [accounts, transfers] = await Promise.all([window.API.listAccounts(), window.API.listTransfers(8)]);
    const as = sumByCur(accounts.filter((a) => a.balance >= 0).map((a) => ({ amt: Number(a.balance), cur: a.currency })));
    const ds = sumByCur(accounts.filter((a) => a.balance < 0).map((a) => ({ amt: Math.abs(Number(a.balance)), cur: a.currency })));
    const assets = as.base, debt = ds.base;
    const statSplit = (o) => (o.USD && o.KHR) ? `<div class="split">${["USD", "KHR"].map((c) => `${c} ${esc(money(o[c], false, c))}`).join("<br>")}</div>` : "";

    screenEl.innerHTML = `
      <div class="stat-grid" style="margin-bottom:8px">
        <div class="stat"><div class="l">${esc(T("a.assets"))}</div><div class="v pos">${money(assets)}</div><div class="alt">${esc(altLine(assets))}</div>${statSplit(as)}</div>
        <div class="stat"><div class="l">${esc(T("a.debt"))}</div><div class="v danger">${money(debt)}</div><div class="alt">${esc(altLine(debt))}</div>${statSplit(ds)}</div>
      </div>
      <div class="section-label">${esc(T("a.yours"))}</div>
      ${accounts.length ? `<div class="list">${accounts.map((a) => {
        const neg = Number(a.balance) < 0;
        return `<div class="item"${editAttr("acc", a)}>
          ${accountIcon(a.type, neg)}
          <div class="mid"><div class="t">${esc(a.name)}</div><div class="s">${esc([T("a.type." + (a.type || "bank")), a.currency || "USD", a.due_day ? T("c.dueDay", { x: a.due_day }) : ""].filter(Boolean).join(" · "))}</div></div>
          <div class="amt ${neg ? "danger" : ""}">${money(a.balance, false, a.currency)}</div>
          ${delBtn("data-del-acc", a.id)}
        </div>`;
      }).join("")}</div>` : `<div class="empty">${esc(T("a.none"))}</div>`}
      <div style="display:flex;gap:10px;margin-top:16px">
        <a class="add-ghost" id="addAccountGhost" style="margin-top:0;flex:1">${esc(T("a.addAccount"))}</a>
        <a class="add-ghost" id="transferGhost" style="margin-top:0;flex:1">${esc(T("a.transfer"))}</a>
      </div>
      ${transfers.length ? `<div class="section-label">${esc(T("a.recentTransfers"))}</div><div class="list">${transfers.map(transferItem).join("")}</div>` : ""}
    `;
    $("addAccountGhost").onclick = modalAccount;
    $("transferGhost").onclick = modalTransfer;
    bindDeletes();
  }

  async function renderTransactions() {
    const [txns, cats] = await Promise.all([window.API.listTransactions({ limit: 300 }), window.API.listCategories()]);
    const usedCatIds = new Set(txns.filter((t) => t.amount < 0).map((t) => t.category_id));
    const catChips = cats.filter((c) => c.kind === "expense" && usedCatIds.has(c.id));
    if (!["all", "income", "expense"].includes(state.txnFilter) && !catChips.some((c) => c.id === state.txnFilter)) state.txnFilter = "all";

    const f = state.txnFilter;
    const shown = txns.filter((t) =>
      f === "all" ? true : f === "income" ? Number(t.amount) > 0 : f === "expense" ? Number(t.amount) < 0 : t.category_id === f);

    const chip = (key, label) => `<span class="chip ${f === key ? "on" : ""}" data-filter="${esc(key)}" role="button" tabindex="0">${esc(label)}</span>`;
    let html = `<div class="chips">${chip("all", T("t.all"))}${chip("income", T("t.income"))}${chip("expense", T("t.expense"))}${catChips.map((c) => chip(c.id, catLabel(c))).join("")}</div>`;

    if (!txns.length) html += `<div class="empty">${esc(T("t.none"))}</div>`;
    else if (!shown.length) html += `<div class="empty">${esc(T("t.noneFilter"))}</div>`;
    else {
      const today = isoDay(new Date());
      const groups = {};
      shown.forEach((t) => { (groups[t.occurred_on] = groups[t.occurred_on] || []).push(t); });
      Object.keys(groups).sort().reverse().forEach((date) => {
        const label = date === today ? `${T("t.today")} · ${fmtDate(date)}` : fmtDate(date, "wmd");
        html += `<div class="date-label">${esc(label)}</div><div class="list">${groups[date].map((t) => txnItem(t, false)).join("")}</div>`;
      });
    }
    screenEl.innerHTML = html;
    screenEl.querySelectorAll("[data-filter]").forEach((el) => {
      const go = () => { state.txnFilter = el.dataset.filter; renderTransactions(); };
      el.onclick = go;
      el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } };
    });
    bindDeletes();
  }

  async function renderBudgets() {
    const m = state.budgetMonth;
    const period = window.API.monthStart(m);
    const monthEnd = isoDay(new Date(m.getFullYear(), m.getMonth() + 1, 0));
    const [cats, budgets, txns] = await Promise.all([
      window.API.listCategories(),
      window.API.listBudgets(period),
      window.API.listTransactions({ from: period, to: monthEnd, limit: 1000 })
    ]);
    const expenseCats = cats.filter((c) => c.kind === "expense");
    const budgetMap = {};
    budgets.forEach((b) => { budgetMap[b.category_id] = Number(b.amount); });
    const spentByCat = {};
    txns.filter((t) => t.amount < 0 && t.category_id).forEach((t) => {
      spentByCat[t.category_id] = (spentByCat[t.category_id] || 0) + Math.abs(tBase(t));
    });

    const totalBudget = Object.values(budgetMap).reduce((s, n) => s + n, 0);
    const totalSpent = expenseCats.reduce((s, c) => s + (spentByCat[c.id] || 0), 0);
    const remaining = totalBudget - totalSpent;
    const pct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;

    const today = new Date();
    const isCurrent = m.getFullYear() === today.getFullYear() && m.getMonth() === today.getMonth();
    const dim = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    let footer = T("b.used", { x: pct });
    if (isCurrent) footer += " · " + T("b.daysLeft", { x: dim - today.getDate() });

    screenEl.innerHTML = `
      <div class="card" style="margin-bottom:8px">
        <div class="row-between" style="align-items:flex-end;margin-bottom:14px;gap:12px">
          <div style="min-width:0"><div class="muted" style="font-size:12.5px;margin-bottom:5px">${esc(T("b.spentOf", { x: money(totalBudget) }))}</div>
          <div style="font-size:26px;font-weight:700;letter-spacing:-0.5px">${money(totalSpent)}</div></div>
          <div style="text-align:right"><div class="muted" style="font-size:12.5px;margin-bottom:5px">${esc(T("b.remaining"))}</div>
          <div style="font-size:18px;font-weight:700" class="${remaining < 0 ? "danger" : "pos"}">${money(remaining)}</div></div>
        </div>
        <div class="track" style="height:10px"><div class="fill" style="width:${Math.min(pct, 100)}%;background:${pct >= 100 ? "var(--red)" : "var(--accent)"}"></div></div>
        <div class="muted" style="font-size:12px;margin-top:8px">${esc(footer)}</div>
      </div>
      <div class="section-label">${esc(T("b.byCategory"))}</div>
      <div class="card">
        ${expenseCats.map((c) => {
          const amt = budgetMap[c.id] || 0, spent = spentByCat[c.id] || 0;
          const p = amt > 0 ? Math.round((spent / amt) * 100) : 0;
          const color = amt === 0 ? "var(--line-strong)" : p >= 100 ? "var(--red)" : p >= 85 ? "var(--amber)" : c.color;
          return `<div class="bar" data-budget-cat="${esc(c.id)}" style="cursor:pointer" role="button" tabindex="0">
            <div class="bar-top"><span><span class="dot" style="background:${c.color}"></span>${esc(catLabel(c))}</span>
            <span class="${amt && p >= 100 ? "danger" : "muted"}">${amt ? `${money(spent)} / ${money(amt)}` : esc(T("b.setBudget"))}</span></div>
            <div class="track"><div class="fill" style="width:${amt ? Math.min(p, 100) : 0}%;background:${color}"></div></div>
          </div>`;
        }).join("")}
      </div>
    `;
    screenEl.querySelectorAll("[data-budget-cat]").forEach((el) => {
      el.onclick = () => {
        const cat = expenseCats.find((c) => c.id === el.dataset.budgetCat);
        modalBudget(cat, budgetMap[cat.id] || 0, period);
      };
    });
  }

  function goalPace(g) {
    const saved = Number(g.saved_amount), target = Number(g.target_amount) || 1;
    if (saved >= target) return ["g", T("g.reached")];
    if (!g.target_date) return ["b", T("g.inProgress")];
    const start = new Date(g.created_at || Date.now()).getTime();
    const end = new Date(g.target_date + "T23:59:59").getTime();
    const nowT = Date.now();
    const expected = end > start ? Math.min(1, Math.max(0, (nowT - start) / (end - start))) : 1;
    return saved / target + 0.02 >= expected ? ["g", T("g.onTrack")] : ["a", T("g.behind")];
  }

  async function renderGoals() {
    const goals = await window.API.listGoals();
    if (!goals.length) {
      screenEl.innerHTML = `<div class="empty">${esc(T("g.none"))}</div><a class="add-ghost" id="addGoalGhost">${esc(T("g.add"))}</a>`;
      $("addGoalGhost").onclick = modalGoal;
      return;
    }
    const C = 2 * Math.PI * 34;
    screenEl.innerHTML = goals.map((g) => {
      const saved = Number(g.saved_amount), target = Number(g.target_amount) || 1;
      const p = Math.max(0, Math.min(1, saved / target));
      const color = g.color || "#3D5AF1";
      const [cls, label] = goalPace(g);
      const by = g.target_date ? " · " + T("g.by", { x: fmtDate(g.target_date, "msy") }) : "";
      return `<div class="card goal-card"${editAttr("goal", g)}>
        <svg class="ring" width="78" height="78" viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r="34" fill="none" style="stroke:var(--track)" stroke-width="9"/>
          <circle cx="42" cy="42" r="34" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p)).toFixed(1)}" transform="rotate(-90 42 42)"/>
          <text x="42" y="47" text-anchor="middle" font-size="16" font-weight="700" style="fill:var(--ink)">${Math.round(p * 100)}%</text>
        </svg>
        <div style="flex:1;min-width:0">
          <div style="font-size:15.5px;font-weight:700;margin-bottom:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(g.name)}</div>
          <div class="muted" style="font-size:13px;margin-bottom:8px">${esc(T("g.of", { a: money(saved), b: money(target) }) + by)}</div>
          <span class="badge ${cls}">${esc(label)}</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px">
          <button class="icon-btn ghost" data-add-funds="${esc(g.id)}" aria-label="${esc(T("g.addTo", { x: g.name }))}">${svg("plus", 18, 2)}</button>
          <span class="item" style="padding:0;border:none">${delBtn("data-del-goal", g.id)}</span>
        </div>
      </div>`;
    }).join("") + `<a class="add-ghost" id="addGoalGhost">${esc(T("g.add"))}</a>`;

    $("addGoalGhost").onclick = modalGoal;
    screenEl.querySelectorAll("[data-add-funds]").forEach((b) => {
      b.onclick = () => modalAddFunds(goals.find((x) => x.id === b.dataset.addFunds));
    });
    bindDeletes();
  }

  async function renderBills() {
    const bills = await window.API.listBills();
    const info = bills.map((b) => ({ b, i: billDueInfo(b) }));
    const dueCount = info.filter((x) => !x.i.postedThisMonth && x.i.diffDays <= 7).length;
    screenEl.innerHTML = `
      <div class="stat-grid" style="margin-bottom:20px">
        <div class="stat"><div class="l">${esc(T("bl.recurring"))}</div><div class="v">${money(bills.reduce((s, b) => s + Number(b.amount), 0))}</div></div>
        <div class="stat"><div class="l">${esc(T("bl.due7"))}</div><div class="v ${dueCount ? "danger" : ""}">${dueCount}</div></div>
      </div>
      ${bills.length ? `<div class="list">${info.map(({ b, i }) => `
        <div class="item"${editAttr("bill", b)}><div class="ic" style="background:var(--accent-soft);color:var(--accent)">${svg("calendar")}</div>
          <div class="mid"><div class="t">${esc(b.name)}</div><div class="s">${esc(T("bl.due", { x: i.dueLabel }))} · <span class="badge ${i.cls}">${esc(i.status)}</span></div>
            <button class="link" data-toggle-auto="${esc(b.id)}" style="font-size:12px;padding:4px 0 0">${esc(T(b.auto_post ? "bl.autoOn" : "bl.autoOff"))}</button></div>
          <div class="amt">${money(b.amount)}</div>
          ${i.postedThisMonth ? "" : `<button class="icon-btn ghost" data-post-bill="${esc(b.id)}" aria-label="${esc(T("bl.logPayment"))}" title="${esc(T("bl.logPayment"))}">${svg("check", 18, 1.9)}</button>`}
          ${delBtn("data-del-bill", b.id)}
        </div>`).join("")}</div>` : `<div class="empty">${esc(T("bl.none"))}</div>`}
      <a class="add-ghost" id="addBillGhost">${esc(T("bl.add"))}</a>
      <p class="muted" style="font-size:12px;text-align:center;margin-top:12px">${esc(T("bl.hint"))}</p>
    `;
    $("addBillGhost").onclick = modalBill;
    bindPostBills(bills);
    screenEl.querySelectorAll("[data-toggle-auto]").forEach((btn) => {
      btn.onclick = async () => {
        const b = bills.find((x) => x.id === btn.dataset.toggleAuto);
        if (!b) return;
        if (!b.auto_post && !b.account_id) { toast(T("bl.needAccount")); return; }
        try {
          await window.API.updateBill(b.id, { auto_post: !b.auto_post });
          toast(T(b.auto_post ? "md.autoOff" : "md.autoOn")); route();
        } catch (e) { toast(e.message || T("md.couldntUpdate")); }
      };
    });
    bindDeletes();
  }

  async function renderDebts() {
    const debts = await window.API.listDebts();
    screenEl.innerHTML = `
      <div class="stat-grid" style="margin-bottom:20px">
        <div class="stat"><div class="l">${esc(T("db.owed"))}</div><div class="v danger">${money(debts.reduce((s, d) => s + toBase(d.balance, d.currency), 0))}</div></div>
        <div class="stat"><div class="l">${esc(T("db.min"))}</div><div class="v">${money(debts.reduce((s, d) => s + toBase(d.min_payment, d.currency), 0))}</div></div>
      </div>
      ${debts.length ? `<div class="list">${debts.map((d) => {
        const sub = (Number(d.apr) ? T("db.apr", { x: d.apr }) : T("db.noInterest")) + (Number(d.min_payment) ? " · " + T("db.minX", { x: money(d.min_payment, false, d.currency) }) : "") + (d.due_day ? " · " + T("c.dueDay", { x: d.due_day }) : "");
        return `<div class="item"${editAttr("debt", d)}>${accountIcon("card", true)}
          <div class="mid"><div class="t">${esc(d.name)}</div><div class="s">${esc(sub)}</div></div>
          <div class="amt danger">${money(d.balance, false, d.currency)}</div>
          ${delBtn("data-del-debt", d.id)}
        </div>`;
      }).join("")}</div>` : `<div class="empty">${esc(T("db.none"))}</div>`}
      <a class="add-ghost" id="addDebtGhost">${esc(T("db.add"))}</a>
    `;
    $("addDebtGhost").onclick = modalDebt;
    bindDeletes();
  }

  async function renderReports() {
    const range = state.reportRange || "month";
    const win = reportWindow(range);
    const now = new Date();
    const sixStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const sixIso = isoDay(sixStart);
    const startIso = win.fromIso < sixIso ? win.fromIso : sixIso;
    const txns = await window.API.listTransactions({ from: startIso, limit: 5000 });

    const byCat = {};
    txns.filter((t) => t.occurred_on >= win.fromIso && (!win.toIso || t.occurred_on <= win.toIso) && t.amount < 0).forEach((t) => {
      const key = t.category_id || "none";
      if (!byCat[key]) byCat[key] = { name: catLabel(t.category), color: t.category ? t.category.color : "#6B7280", amt: 0 };
      byCat[key].amt += Math.abs(tBase(t));
    });
    const segs = Object.values(byCat).sort((a, b) => b.amt - a.amt);
    const total = segs.reduce((s, g) => s + g.amt, 0);

    const R = 70, Cx = 80, Cy = 80;
    let acc = 0;
    const arcs = total > 0 ? segs.map((g) => {
      const frac = g.amt / total;
      if (frac >= 0.9999) return `<circle cx="${Cx}" cy="${Cy}" r="${R}" fill="${g.color}"/>`;
      const a0 = acc * 2 * Math.PI - Math.PI / 2; acc += frac;
      const a1 = acc * 2 * Math.PI - Math.PI / 2;
      const x0 = Cx + R * Math.cos(a0), y0 = Cy + R * Math.sin(a0);
      const x1 = Cx + R * Math.cos(a1), y1 = Cy + R * Math.sin(a1);
      return `<path d="M${Cx} ${Cy} L${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${frac > 0.5 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z" fill="${g.color}"/>`;
    }).join("") : "";

    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: fmtD(d, "ms"), inc: 0, exp: 0 });
    }
    txns.forEach((t) => {
      const mm = months.find((x) => x.key === t.occurred_on.slice(0, 7));
      if (!mm) return;
      if (t.amount > 0) mm.inc += tBase(t); else mm.exp += Math.abs(tBase(t));
    });
    const maxV = Math.max(1, ...months.map((x) => Math.max(x.inc, x.exp)));
    const gw = 320 / months.length, base = 150, maxH = 118;
    const bars = months.map((mm, i) => {
      const x = i * gw + gw / 2;
      const ih = (mm.inc / maxV) * maxH, eh = (mm.exp / maxV) * maxH;
      return `<rect x="${(x - 15).toFixed(1)}" y="${(base - ih).toFixed(1)}" width="12" height="${ih.toFixed(1)}" rx="2" style="fill:var(--green)"><title>${mm.label}: ${money(mm.inc)}</title></rect>
        <rect x="${(x + 3).toFixed(1)}" y="${(base - eh).toFixed(1)}" width="12" height="${eh.toFixed(1)}" rx="2" style="fill:var(--red)"><title>${mm.label}: ${money(mm.exp)}</title></rect>
        <text x="${x.toFixed(1)}" y="166" text-anchor="middle" font-size="10" style="fill:var(--muted)">${esc(mm.label)}</text>`;
    }).join("");

    const ranges = [["month", "r.month"], ["last", "r.last"], ["3m", "r.3m"], ["6m", "r.6m"], ["year", "r.year"]];
    screenEl.innerHTML = `
      <div class="chips">${ranges.map(([k, l]) => `<span class="chip ${k === range ? "on" : ""}" data-range="${k}" role="button" tabindex="0">${esc(T(l))}</span>`).join("")}</div>
      <div class="section-label" style="margin-top:4px">${esc(T("r.byCategory", { x: win.label }))}</div>
      <div class="card" style="margin-bottom:8px">
        ${total > 0 ? `
        <div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">
          <svg width="160" height="160" viewBox="0 0 160 160" role="img" aria-label="${esc(T("r.byCategory", { x: win.label }))}">
            ${arcs}<circle cx="80" cy="80" r="46" style="fill:var(--card)"/>
            <text x="80" y="74" text-anchor="middle" font-size="11" style="fill:var(--muted)">${esc(T("r.total"))}</text>
            <text x="80" y="92" text-anchor="middle" font-size="14" font-weight="700" style="fill:var(--ink)">${money(total)}</text>
          </svg>
          <div style="flex:1;min-width:150px">
            ${segs.map((g) => `<div style="display:flex;align-items:center;gap:8px;margin-bottom:9px;font-size:13px">
              <span class="dot" style="background:${g.color};margin:0"></span><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(g.name)}</span>
              <b style="margin-left:auto">${money(g.amt)}</b>
              <span class="muted" style="width:40px;text-align:right">${Math.round(g.amt / total * 100)}%</span></div>`).join("")}
          </div>
        </div>` : `<div class="empty">${esc(T("r.noSpending"))}</div>`}
      </div>

      <div class="section-label">${esc(T("r.trend"))}</div>
      <div class="card">
        <svg viewBox="0 0 320 180" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(T("r.trend"))}">${bars}</svg>
        <div style="display:flex;gap:18px;font-size:12px;color:var(--muted);margin-top:8px">
          <span><span class="dot" style="background:var(--green)"></span>${esc(T("t.income"))}</span>
          <span><span class="dot" style="background:var(--red)"></span>${esc(T("t.expense"))}</span>
        </div>
      </div>

      <a class="add-ghost" id="exportBtn">${esc(T("r.export"))}</a>
    `;
    $("exportBtn").onclick = exportCSV;
    screenEl.querySelectorAll("[data-range]").forEach((c) => {
      const go = () => { state.reportRange = c.dataset.range; renderReports(); };
      c.onclick = go;
      c.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } };
    });
  }

  async function exportCSV() {
    if (window.TG && window.TG.inTelegram) {
      toast(T("r.openBrowser"));
      window.TG.openExternal(location.href.split("#")[0] + "#/reports");
      return;
    }
    try {
      const rows = await window.API.listTransactions({ limit: 5000 });
      const head = ["Date", "Description", "Category", "Account", "Amount"];
      const lines = [head].concat(rows.map((t) => [t.occurred_on, t.name, t.category ? t.category.name : "", t.account ? t.account.name : "", t.amount]));
      const csv = "\uFEFF" + lines.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = "mymoney-transactions.csv"; a.click();
      URL.revokeObjectURL(url);
      toast(T("r.exported"));
    } catch (e) { toast(e.message || T("c.couldntSave")); }
  }

  function prefsCard() {
    const L = window.Prefs.lang, th = window.Prefs.theme;
    return `<div class="section-label">${esc(T("m.prefs"))}</div>
      <div class="card">
        <div class="set-row"><div class="k">${esc(T("p.language"))}</div>
          <div class="pill-group" role="group" aria-label="${esc(T("p.language"))}">
            <button type="button" data-lang="en" class="${L === "en" ? "on" : ""}">English</button>
            <button type="button" data-lang="km" class="${L === "km" ? "on" : ""}">ខ្មែរ</button>
          </div></div>
        <div class="set-row"><div class="k">${esc(T("p.theme"))}</div>
          <div class="pill-group" role="group" aria-label="${esc(T("p.theme"))}">
            <button type="button" data-theme-set="light" class="${th === "light" ? "on" : ""}">${esc(T("p.light"))}</button>
            <button type="button" data-theme-set="dark" class="${th === "dark" ? "on" : ""}">${esc(T("p.dark"))}</button>
            <button type="button" data-theme-set="auto" class="${th === "auto" ? "on" : ""}">${esc(T("p.auto"))}</button>
          </div></div>
      </div>`;
  }
  function bindPrefs() {
    screenEl.querySelectorAll("[data-lang]").forEach((b) => b.onclick = () => window.Prefs.setLang(b.dataset.lang));
    screenEl.querySelectorAll("[data-theme-set]").forEach((b) => b.onclick = () => window.Prefs.setTheme(b.dataset.themeSet));
  }

  function renderMore() {
    const link = (href, label, sub) => `<a href="${href}" class="set-row"><div class="k">${esc(label)}<small>${esc(sub)}</small></div>
      <span style="color:var(--faint)">${svg("chevron", 18, 2)}</span></a>`;
    screenEl.innerHTML = `
      <a href="#/settings" class="card profile-head" style="margin-top:8px">
        <div class="avatar lg" id="moreAvatar"></div>
        <div style="min-width:0;flex:1"><div style="font-weight:700;font-size:16px">${esc(state.profileName)}</div>
          <div class="muted" style="font-size:12.5px">${esc(T("s.editProfile"))}</div></div>
        <span style="color:var(--faint)">${svg("chevron", 18, 2)}</span>
      </a>
      <div class="card" style="margin-top:12px">
        ${link("#/bills", T("m.bills"), T("m.billsSub"))}
        ${link("#/debts", T("m.debts"), T("m.debtsSub"))}
        ${link("#/reports", T("m.reports"), T("m.reportsSub"))}
        ${link("#/settings", T("m.settings"), T("m.settingsSub"))}
      </div>
      ${prefsCard()}
      <div style="margin-top:20px"><button class="btn-outline" id="signOutBtn">${esc(T("m.signOut"))}</button></div>
    `;
    paintAvatar($("moreAvatar"));
    bindPrefs();
    $("signOutBtn").onclick = () => window.Auth.signOut();
  }

  async function renderSettings() {
    const [profile, cats] = await Promise.all([window.API.getProfile(), window.API.listCategories()]);
    state.profile = profile;
    state.currency = profile.base_currency === "KHR" ? "KHR" : "USD";
    state.rate = Number(profile.khr_per_usd) || 4100;
    screenEl.innerHTML = `
      <div class="card profile-head" style="margin-top:8px">
        <div class="avatar xl" id="setAvatar"></div>
        <div style="flex:1;min-width:0;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn-ghost" id="pickPhoto" style="flex:1;padding:9px 10px">${esc(T("s.changePhoto"))}</button>
          ${profile.avatar_url ? `<button class="btn-ghost danger-ghost" id="removePhoto" style="flex:1;padding:9px 10px">${esc(T("s.removePhoto"))}</button>` : ""}
        </div>
        <input type="file" id="photoInput" accept="image/*" class="hidden">
      </div>
      <div class="card" style="margin-top:12px">
        <div class="field"><label for="setName">${esc(T("c.name"))}</label><input id="setName" value="${esc(profile.name || "")}"></div>
        <div class="row2">
          <div class="field"><label for="setCur">${esc(T("s.currency"))}</label><select id="setCur">${curOpts(state.currency)}</select></div>
          <div class="field"><label for="setRate">${esc(T("s.rate"))}</label><input id="setRate" type="number" min="1" step="1" inputmode="numeric" value="${state.rate}"></div>
        </div>
        <p class="muted" style="font-size:12px;margin:-6px 0 12px">${esc(T("s.rateHint"))}</p>
        <button class="btn-primary" id="saveProfile">${esc(T("c.save"))}</button>
      </div>
      ${prefsCard()}
      <div class="section-label">${esc(T("s.alerts"))}</div>
      <div class="card">
        <label class="set-row" style="cursor:pointer"><div class="k">${esc(T("s.alertsOn"))}</div>
          <input type="checkbox" id="setAlerts" ${profile.alerts_enabled ? "checked" : ""} style="width:20px;height:20px;accent-color:var(--accent)"></label>
        <div class="field" style="margin-top:10px"><label for="setChat">${esc(T("s.chatId"))}</label><input id="setChat" inputmode="numeric" placeholder="-100…" value="${esc(profile.telegram_chat_id || "")}"></div>
        <p class="muted" style="font-size:12px;margin:-6px 0 12px">${esc(T("s.alertsHint"))}</p>
        <button class="btn-primary" id="saveAlerts">${esc(T("c.save"))}</button>
        <div style="display:flex;gap:10px;margin-top:10px">
          <button class="btn-ghost" id="testAlert" style="flex:1">${esc(T("s.testAlert"))}</button>
          <button class="btn-ghost" id="sendReport" style="flex:1">${esc(T("s.sendReport"))}</button>
        </div>
      </div>
      <div class="section-label">${esc(T("s.categories"))}</div>
      <div class="card">
        ${cats.map((c) => `<div class="set-row"><div class="k"><span class="dot" style="background:${c.color}"></span>${esc(catLabel(c))} <small>${esc(T(c.kind === "income" ? "s.income" : "s.expense"))}</small></div></div>`).join("")}
      </div>
      <a class="add-ghost" id="addCatGhost">${esc(T("s.addCategory"))}</a>
    `;
    paintAvatar($("setAvatar"));
    $("pickPhoto").onclick = () => $("photoInput").click();
    $("photoInput").onchange = async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (!/^image\//.test(f.type)) { toast(T("s.photoBad")); return; }
      try {
        const url = await shrinkPhoto(f, 256);
        await window.API.updateProfile({ avatar_url: url });
        state.profile.avatar_url = url; toast(T("s.photoSaved")); route();
      } catch (err) { toast(err.message || T("c.couldntSave")); }
    };
    if ($("removePhoto")) $("removePhoto").onclick = async () => {
      try { await window.API.updateProfile({ avatar_url: null }); state.profile.avatar_url = null; toast(T("s.photoRemoved")); route(); }
      catch (err) { toast(err.message || T("c.couldntSave")); }
    };
    bindPrefs();
    $("saveProfile").onclick = async () => {
      try {
        const name = $("setName").value.trim();
        const cur = $("setCur").value;
        const rate = parseFloat($("setRate").value);
        if (!(rate > 0)) { toast(T("s.needRate")); return; }
        await window.API.updateProfile({ name, base_currency: cur, khr_per_usd: rate });
        state.currency = cur; state.rate = rate; state.profileName = name || state.profileName;
        toast(T("c.saved"));
      } catch (e) { toast(e.message || T("c.couldntSave")); }
    };
    $("saveAlerts").onclick = async () => {
      try {
        const chat = $("setChat").value.trim();
        if (chat && !/^-?\d+$/.test(chat)) { toast(T("s.badChat")); return; }
        await window.API.updateProfile({ telegram_chat_id: chat || null, alerts_enabled: $("setAlerts").checked, alert_lang: Prefs.lang });
        toast(T("c.saved"));
      } catch (e) { toast(e.message || T("c.couldntSave")); }
    };
    const rpcBtn = (id, fn) => $(id).onclick = async () => {
      const b = $(id); b.disabled = true;
      try {
        const r = await fn();
        toast(T("s.rpc." + (r || "sent")));
      } catch (e) { toast(e.message || T("c.couldntSave")); }
      finally { b.disabled = false; }
    };
    rpcBtn("testAlert", window.API.sendTestAlert);
    rpcBtn("sendReport", window.API.sendMyReport);
    $("addCatGhost").onclick = modalCategory;
  }

  // ========================================================
  // MODALS (create / edit)
  // ========================================================

  async function modalTransaction(rec, presetKind) {
    const e = isRec(rec) ? rec : null;
    const [accounts, cats] = await Promise.all([window.API.listAccounts(), window.API.listCategories()]);
    if (!accounts.length) { toast(T("md.needAccountFirst")); location.hash = "#/accounts"; return; }
    let kind = e ? (Number(e.amount) > 0 ? "income" : "expense") : (presetKind === "income" ? "income" : "expense");
    const expenseFirst = cats.filter((c) => c.kind === kind).concat(cats.filter((c) => c.kind !== kind));
    openModal(`
      <h3>${esc(T(e ? "md.editTxn" : "md.addTxn"))}</h3>
      <div class="seg" id="txnSeg">
        <button type="button" data-k="expense" class="${kind === "expense" ? "on" : ""}">${esc(T("t.expense"))}</button>
        <button type="button" data-k="income" class="${kind === "income" ? "on" : ""}">${esc(T("t.income"))}</button>
      </div>
      ${fieldRow("txnName", T("c.description"), "text", e ? e.name : "", `placeholder="${esc(T("md.txnPh"))}"`)}
      ${fieldRow("txnAmount", T("c.amount"), "number", e ? Math.abs(Number(e.amount)) : "", 'step="0.01" min="0" inputmode="decimal" placeholder="0.00"')}
      <div class="row2">
        <div class="field"><label for="txnAcc">${esc(T("c.account"))}</label><select id="txnAcc">${optionList(accounts, "id", accLabel, e && e.account_id)}</select></div>
        <div class="field"><label for="txnCat">${esc(T("c.category"))}</label><select id="txnCat"><option value="">—</option>${optionList(expenseFirst, "id", catLabel, e ? e.category_id : expenseFirst[0] && expenseFirst[0].id)}</select></div>
      </div>
      ${fieldRow("txnDate", T("c.date"), "date", e ? e.occurred_on : isoDay(new Date()))}
      ${modalActions(e ? "c.save" : "c.add")}
    `);
    const seg = $("txnSeg");
    seg.querySelectorAll("button").forEach((b) => b.onclick = () => {
      kind = b.dataset.k;
      seg.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      const cat = cats.find((c) => c.kind === kind);
      if (cat) $("txnCat").value = cat.id;
    });
    $("mCancel").onclick = closeModal;
    $("mSave").onclick = async () => {
      const name = $("txnName").value.trim();
      const amtRaw = parseFloat($("txnAmount").value);
      if (!name || !(amtRaw > 0)) { toast(T("md.needDescAmount")); return; }
      try {
        const row = {
          name, amount: kind === "income" ? Math.abs(amtRaw) : -Math.abs(amtRaw),
          account_id: $("txnAcc").value, category_id: $("txnCat").value || null, occurred_on: $("txnDate").value
        };
        if (e) await window.API.updateTransaction(e.id, row); else await window.API.addTransaction(row);
        closeModal(); toast(T(e ? "c.saved" : "md.txnAdded")); route();
      } catch (e) { toast(e.message || T("c.couldntSave")); }
    };
  }

  function modalAccount(rec) {
    const e = isRec(rec) ? rec : null;
    openModal(`
      <h3>${esc(T(e ? "md.editAccount" : "md.addAccount"))}</h3>
      ${fieldRow("accName", T("c.name"), "text", e ? e.name : "", `placeholder="${esc(T("md.accPh"))}"`)}
      <div class="field"><label for="accType">${esc(T("md.type"))}</label><select id="accType">
        ${["bank", "card", "cash", "ewallet"].map((k) => `<option value="${k}"${e && e.type === k ? " selected" : ""}>${esc(T("a.type." + k))}</option>`).join("")}</select></div>
      <div class="row2">
        <div class="field"><label for="accCur">${esc(T("c.currency"))}</label><select id="accCur">${curOpts(e ? (e.currency || "USD") : state.currency)}</select></div>
        ${fieldRow("accBal", T(e ? "md.openingBalance" : "md.currentBalance"), "number", e ? Number(e.opening_balance || 0) : "", 'step="0.01" inputmode="decimal" placeholder="0.00"')}
      </div>
      ${e ? `<p class="muted" style="font-size:12px;margin:-6px 0 12px">${esc(T("md.openingHint", { x: money(e.balance, false, e.currency) }))}</p>` : ""}
      <div id="accDueWrap" class="hidden">${fieldRow("accDue", T("c.dueDayLabel"), "number", e && e.due_day ? e.due_day : "", 'min="1" max="31" inputmode="numeric" placeholder="15"')}
        <p class="muted" style="font-size:12px;margin:-6px 0 12px">${esc(T("md.cardNegHint"))}</p></div>
      ${modalActions(e ? "c.save" : "c.add")}
    `);
    const syncDue = () => $("accDueWrap").classList.toggle("hidden", $("accType").value !== "card");
    $("accType").onchange = syncDue; syncDue();
    $("mCancel").onclick = closeModal;
    $("mSave").onclick = async () => {
      const name = $("accName").value.trim();
      if (!name) { toast(T("md.needName")); return; }
      const type = $("accType").value;
      const due = parseInt($("accDue").value, 10);
      try {
        const row = { name, type, currency: $("accCur").value, opening_balance: parseFloat($("accBal").value) || 0,
          due_day: type === "card" && due >= 1 && due <= 31 ? due : null };
        if (e) await window.API.updateAccount(e.id, row); else await window.API.addAccount(row);
        closeModal(); toast(T(e ? "c.saved" : "md.accAdded")); route();
      } catch (e) { toast(e.message || T("c.couldntSave")); }
    };
  }

  function modalGoal(rec) {
    const e = isRec(rec) ? rec : null;
    openModal(`
      <h3>${esc(T(e ? "g.edit" : "g.new"))}</h3>
      ${fieldRow("goalName", T("g.name"), "text", e ? e.name : "", `placeholder="${esc(T("g.namePh"))}"`)}
      <div class="row2">${fieldRow("goalTarget", T("g.target"), "number", e ? Number(e.target_amount) : "", 'step="0.01" min="0" inputmode="decimal" placeholder="0.00"')}${fieldRow("goalSaved", T("g.savedSoFar"), "number", e ? Number(e.saved_amount) : "0", 'step="0.01" min="0" inputmode="decimal"')}</div>
      ${fieldRow("goalDate", T("g.targetDate"), "date", e && e.target_date ? e.target_date : "")}
      ${modalActions(e ? "c.save" : "c.add")}
    `);
    $("mCancel").onclick = closeModal;
    $("mSave").onclick = async () => {
      const name = $("goalName").value.trim();
      const target = parseFloat($("goalTarget").value);
      if (!name || !(target > 0)) { toast(T("g.needNameTarget")); return; }
      try {
        const row = { name, target_amount: target, saved_amount: parseFloat($("goalSaved").value) || 0, target_date: $("goalDate").value || null };
        if (e) await window.API.updateGoal(e.id, row); else await window.API.addGoal(row);
        closeModal(); toast(T(e ? "c.saved" : "g.goalAdded")); route();
      } catch (e) { toast(e.message || T("c.couldntSave")); }
    };
  }

  function modalAddFunds(g) {
    if (!g) return;
    openModal(`
      <h3>${esc(T("g.addTo", { x: g.name }))}</h3>
      <p class="muted" style="margin-bottom:16px;font-size:13.5px">${esc(T("g.of", { a: money(g.saved_amount), b: money(g.target_amount) }))}</p>
      ${fieldRow("fundAmt", T("g.amountToAdd"), "number", "", 'step="0.01" min="0" inputmode="decimal" placeholder="0.00"')}
      ${modalActions()}
    `);
    $("mCancel").onclick = closeModal;
    $("mSave").onclick = async () => {
      const add = parseFloat($("fundAmt").value);
      if (!(add > 0)) { toast(T("md.needAmount")); return; }
      try {
        await window.API.updateGoal(g.id, { saved_amount: Number(g.saved_amount) + add });
        closeModal(); toast(T("g.added")); route();
      } catch (e) { toast(e.message || T("c.couldntSave")); }
    };
  }

  function modalBudget(cat, current, period) {
    openModal(`
      <h3>${esc(T("b.title", { x: catLabel(cat) }))}</h3>
      <p class="muted" style="margin-bottom:16px;font-size:13.5px">${esc(T("b.monthly", { x: fmtMonth(new Date(period + "T00:00:00"), true) }))}</p>
      ${fieldRow("budAmt", T("c.amount"), "number", current || "", 'step="0.01" min="0" inputmode="decimal" placeholder="0.00"')}
      ${modalActions("c.save")}
    `);
    $("mCancel").onclick = closeModal;
    $("mSave").onclick = async () => {
      try {
        await window.API.upsertBudget(cat.id, period, parseFloat($("budAmt").value) || 0);
        closeModal(); toast(T("b.saved")); route();
      } catch (e) { toast(e.message || T("c.couldntSave")); }
    };
  }

  async function modalBill(rec) {
    const e = isRec(rec) ? rec : null;
    const [accounts, cats] = await Promise.all([window.API.listAccounts(), window.API.listCategories()]);
    const expenseCats = cats.filter((c) => c.kind === "expense");
    openModal(`
      <h3>${esc(T(e ? "bl.editTitle" : "bl.addTitle"))}</h3>
      ${fieldRow("billName", T("c.name"), "text", e ? e.name : "", `placeholder="${esc(T("bl.namePh"))}"`)}
      <div class="row2">${fieldRow("billAmt", T("c.amount"), "number", e ? Number(e.amount) : "", 'step="0.01" min="0" inputmode="decimal" placeholder="0.00"')}${fieldRow("billDay", T("bl.dueDay"), "number", e && e.due_day ? e.due_day : "", 'min="1" max="31" inputmode="numeric" placeholder="19"')}</div>
      <div class="row2">
        <div class="field"><label for="billAcc">${esc(T("bl.payFrom"))}</label><select id="billAcc"><option value="">—</option>${optionList(accounts, "id", accLabel, e && e.account_id)}</select></div>
        <div class="field"><label for="billCat">${esc(T("c.category"))}</label><select id="billCat"><option value="">—</option>${optionList(expenseCats, "id", catLabel, e && e.category_id)}</select></div>
      </div>
      <label for="billAuto" style="display:flex;align-items:center;gap:10px;margin:2px 0 16px;font-size:14px;cursor:pointer">
        <input type="checkbox" id="billAuto" ${e && e.auto_post ? "checked" : ""} style="width:18px;height:18px;accent-color:var(--accent)">
        <span>${esc(T("bl.autoLabel"))}<br><span class="muted" style="font-size:12px">${esc(T("bl.autoHint"))}</span></span>
      </label>
      ${modalActions(e ? "c.save" : "c.add")}
    `);
    $("mCancel").onclick = closeModal;
    $("mSave").onclick = async () => {
      const name = $("billName").value.trim();
      const amt = parseFloat($("billAmt").value);
      if (!name || !(amt > 0)) { toast(T("md.needDescAmount")); return; }
      const accountId = $("billAcc").value || null;
      const autoPost = $("billAuto").checked;
      if (autoPost && !accountId) { toast(T("bl.pickAccount")); return; }
      try {
        const row = {
          name, amount: amt, due_day: parseInt($("billDay").value) || null,
          account_id: accountId, category_id: $("billCat").value || null, auto_post: autoPost
        };
        if (e) await window.API.updateBill(e.id, row); else await window.API.addBill(row);
        closeModal(); toast(T(e ? "c.saved" : "bl.billAdded")); route();
      } catch (e) { toast(e.message || T("c.couldntSave")); }
    };
  }

  function modalDebt(rec) {
    const e = isRec(rec) ? rec : null;
    openModal(`
      <h3>${esc(T(e ? "db.editTitle" : "db.addTitle"))}</h3>
      ${fieldRow("debtName", T("c.name"), "text", e ? e.name : "", `placeholder="${esc(T("db.namePh"))}"`)}
      <div class="row2">${fieldRow("debtBal", T("db.balance"), "number", e ? Number(e.balance) : "", 'step="0.01" min="0" inputmode="decimal" placeholder="0.00"')}${fieldRow("debtApr", T("db.aprLabel"), "number", e ? Number(e.apr || 0) : "", 'step="0.01" min="0" inputmode="decimal" placeholder="0"')}</div>
      <div class="row2">${fieldRow("debtMin", T("db.minLabel"), "number", e ? Number(e.min_payment || 0) : "", 'step="0.01" min="0" inputmode="decimal" placeholder="0.00"')}
        <div class="field"><label for="debtCur">${esc(T("c.currency"))}</label><select id="debtCur">${curOpts(e ? (e.currency || "USD") : state.currency)}</select></div></div>
      ${fieldRow("debtDue", T("c.dueDayLabel"), "number", e && e.due_day ? e.due_day : "", 'min="1" max="31" inputmode="numeric" placeholder="25"')}
      ${modalActions(e ? "c.save" : "c.add")}
    `);
    $("mCancel").onclick = closeModal;
    $("mSave").onclick = async () => {
      const name = $("debtName").value.trim();
      if (!name) { toast(T("md.needName")); return; }
      try {
        const due = parseInt($("debtDue").value, 10);
        const row = { name, balance: parseFloat($("debtBal").value) || 0, apr: parseFloat($("debtApr").value) || 0, min_payment: parseFloat($("debtMin").value) || 0,
          currency: $("debtCur").value, due_day: due >= 1 && due <= 31 ? due : null };
        if (e) await window.API.updateDebt(e.id, row); else await window.API.addDebt(row);
        closeModal(); toast(T(e ? "c.saved" : "db.added")); route();
      } catch (e) { toast(e.message || T("c.couldntSave")); }
    };
  }

  function modalCategory() {
    const colors = ["#3D5AF1", "#15A26B", "#E8912B", "#9B51C7", "#E5484D", "#C77D14", "#6B7280"];
    openModal(`
      <h3>${esc(T("md.addCategory"))}</h3>
      ${fieldRow("catName", T("c.name"), "text", "", `placeholder="${esc(T("md.catPh"))}"`)}
      <div class="seg" id="catKind"><button type="button" data-k="expense" class="on">${esc(T("t.expense"))}</button><button type="button" data-k="income">${esc(T("t.income"))}</button></div>
      <div class="field"><label>${esc(T("md.color"))}</label><div id="catColors" style="display:flex;gap:10px;flex-wrap:wrap">
        ${colors.map((c, i) => `<button type="button" data-c="${c}" aria-label="${c}" style="width:32px;height:32px;border-radius:50%;background:${c};border:3px solid ${i === 0 ? "var(--ink)" : "transparent"}"></button>`).join("")}
      </div></div>
      ${modalActions()}
    `);
    let kind = "expense", color = colors[0];
    $("catKind").querySelectorAll("button").forEach((b) => b.onclick = () => {
      kind = b.dataset.k; b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    });
    $("catColors").querySelectorAll("button").forEach((b) => b.onclick = () => {
      color = b.dataset.c; b.parentElement.querySelectorAll("button").forEach((x) => x.style.borderColor = "transparent"); b.style.borderColor = "var(--ink)";
    });
    $("mCancel").onclick = closeModal;
    $("mSave").onclick = async () => {
      const name = $("catName").value.trim();
      if (!name) { toast(T("md.needName")); return; }
      try { await window.API.addCategory({ name, kind, color }); closeModal(); toast(T("md.catAdded")); route(); }
      catch (e) { toast(e.message || T("c.couldntSave")); }
    };
  }

  // ---------- phase-2 helpers ----------
  function billDueInfo(b) {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const dimN = new Date(y, m + 1, 0).getDate();
    const day = Math.min(b.due_day || 1, dimN);
    const due = new Date(y, m, day);
    const today = new Date(y, m, now.getDate());
    const diffDays = Math.round((due - today) / 86400000);
    const postedThisMonth = b.last_posted && b.last_posted >= window.API.monthStart();
    let status = T("bl.status.upcoming"), cls = "b";
    if (postedThisMonth) { status = T("bl.status.logged"); cls = "g"; }
    else if (diffDays < 0) { status = T("bl.status.overdue"); cls = "r"; }
    else if (diffDays === 0) { status = T("bl.status.today"); cls = "a"; }
    else if (diffDays <= 7) { status = T("bl.status.in", { x: diffDays }); cls = "a"; }
    return { due, day, diffDays, postedThisMonth, status, cls, dueLabel: fmtD(due, "md") };
  }

  function reportWindow(range) {
    const now = new Date(), y = now.getFullYear(), m = now.getMonth();
    let from, to = null, label;
    if (range === "last") { from = new Date(y, m - 1, 1); to = new Date(y, m, 0); label = T("r.lastMonthL"); }
    else if (range === "3m") { from = new Date(y, m - 2, 1); label = T("r.3mL"); }
    else if (range === "6m") { from = new Date(y, m - 5, 1); label = T("r.6mL"); }
    else if (range === "year") { from = new Date(y, 0, 1); label = T("r.year"); }
    else { from = new Date(y, m, 1); label = T("r.month"); }
    return { fromIso: isoDay(from), toIso: to ? isoDay(to) : null, label };
  }

  function transferItem(t) {
    return `<div class="item">
      <div class="ic" style="background:var(--accent-soft);color:var(--accent)">${svg("transfer")}</div>
      <div class="mid"><div class="t">${esc(t.from ? t.from.name : "—")} → ${esc(t.to ? t.to.name : "—")}</div><div class="s">${esc(T("a.transferLabel"))} · ${esc(fmtDate(t.occurred_on))}</div></div>
      <div class="amt">${money(t.amount, false, t.from && t.from.currency)}${t.to_amount && t.to && t.from && t.to.currency !== t.from.currency ? `<div class="muted" style="font-size:11.5px;font-weight:500">→ ${money(t.to_amount, false, t.to.currency)}</div>` : ""}</div>
      ${delBtn("data-del-transfer", t.id)}
    </div>`;
  }

  async function modalTransfer() {
    const accounts = await window.API.listAccounts();
    if (accounts.length < 2) { toast(T("md.twoAccounts")); location.hash = "#/accounts"; return; }
    openModal(`
      <h3>${esc(T("md.transferTitle"))}</h3>
      <div class="row2">
        <div class="field"><label for="trFrom">${esc(T("md.from"))}</label><select id="trFrom">${optionList(accounts, "id", accLabel)}</select></div>
        <div class="field"><label for="trTo">${esc(T("md.to"))}</label><select id="trTo">${optionList(accounts, "id", accLabel)}</select></div>
      </div>
      ${fieldRow("trAmt", T("c.amount"), "number", "", 'step="0.01" min="0" inputmode="decimal" placeholder="0.00"')}
      <div id="trFxWrap" class="hidden">${fieldRow("trToAmt", T("md.received"), "number", "", 'step="0.01" min="0" inputmode="decimal"')}
        <p class="muted" id="trFxHint" style="font-size:12px;margin:-6px 0 12px"></p></div>
      ${fieldRow("trDate", T("c.date"), "date", isoDay(new Date()))}
      ${modalActions("a.transfer")}
    `);
    const toSel = $("trTo");
    if (toSel.options.length > 1) toSel.selectedIndex = 1;
    const curOf = (id) => (accounts.find((a) => a.id === id) || {}).currency || "USD";
    let toEdited = false;
    const fx = () => {
      const fc = curOf($("trFrom").value), tc = curOf($("trTo").value);
      const cross = fc !== tc;
      $("trFxWrap").classList.toggle("hidden", !cross);
      if (!cross) return;
      const r = Number(state.rate) || 4100;
      $("trFxHint").textContent = T("md.fxHint", { r: r.toLocaleString("en-US") });
      $("trToAmt").previousElementSibling.textContent = T("md.received") + " (" + tc + ")";
      const amt = parseFloat($("trAmt").value);
      if (!toEdited && amt > 0) $("trToAmt").value = fc === "USD" ? Math.round(amt * r) : (amt / r).toFixed(2);
    };
    $("trFrom").onchange = () => { toEdited = false; fx(); };
    $("trTo").onchange = () => { toEdited = false; fx(); };
    $("trAmt").oninput = fx;
    $("trToAmt").oninput = () => { toEdited = true; };
    fx();
    $("mCancel").onclick = closeModal;
    $("mSave").onclick = async () => {
      const from = $("trFrom").value, to = $("trTo").value;
      const amt = parseFloat($("trAmt").value);
      if (from === to) { toast(T("md.differentAccounts")); return; }
      if (!(amt > 0)) { toast(T("md.needAmount")); return; }
      try {
        const cross = curOf(from) !== curOf(to);
        const toAmt = parseFloat($("trToAmt").value);
        if (cross && !(toAmt > 0)) { toast(T("md.needAmount")); return; }
        await window.API.addTransfer({ from_account_id: from, to_account_id: to, amount: amt, to_amount: cross ? toAmt : null, occurred_on: $("trDate").value });
        closeModal(); toast(T("md.transferAdded")); route();
      } catch (e) { toast(e.message || T("c.couldntSave")); }
    };
  }

  function bindPostBills(bills) {
    screenEl.querySelectorAll("[data-post-bill]").forEach((btn) => {
      btn.onclick = () => postBill(bills.find((x) => x.id === btn.dataset.postBill));
    });
  }
  async function postBill(b) {
    if (!b) return;
    try {
      let accountId = b.account_id;
      if (!accountId) {
        const accts = await window.API.listAccounts();
        if (!accts.length) { toast(T("md.needAccountFirst")); return; }
        accountId = accts[0].id;
      }
      await window.API.addTransaction({
        name: b.name, amount: -Math.abs(Number(b.amount)), account_id: accountId,
        category_id: b.category_id || null, occurred_on: isoDay(billDueInfo(b).due), note: "Recurring bill"
      });
      await window.API.updateBill(b.id, { last_posted: window.API.monthStart() });
      toast(T("bl.logged")); route();
    } catch (e) { toast(e.message || T("c.couldntSave")); }
  }

  // ---------- deletes ----------
  function bindDeletes() {
    const wire = (attr, fn, labelKey) =>
      screenEl.querySelectorAll(`[${attr}]`).forEach((b) => b.onclick = async () => {
        const msg = T("c.confirmDelete", { x: T(labelKey) });
        const ok = window.TG ? await window.TG.confirmAsync(msg) : confirm(msg);
        if (!ok) return;
        try { await fn(b.getAttribute(attr)); toast(T("c.deleted")); route(); }
        catch (e) { toast(e.message || T("c.couldntDelete")); }
      });
    wire("data-del-txn", window.API.deleteTransaction, "x.transaction");
    wire("data-del-acc", window.API.deleteAccount, "x.account");
    wire("data-del-bill", window.API.deleteBill, "x.bill");
    wire("data-del-debt", window.API.deleteDebt, "x.debt");
    wire("data-del-transfer", window.API.deleteTransfer, "x.transfer");
    wire("data-del-goal", window.API.deleteGoal, "x.goal");
  }

  // ---------- month switcher (Budgets) ----------
  $("monthPrev").onclick = () => { const m = state.budgetMonth; state.budgetMonth = new Date(m.getFullYear(), m.getMonth() - 1, 1); route(); };
  $("monthNext").onclick = () => { const m = state.budgetMonth; state.budgetMonth = new Date(m.getFullYear(), m.getMonth() + 1, 1); route(); };

  // ========================================================
  // INIT
  // ========================================================
  async function init(user) {
    state.user = user;
    window.API.setUser(user.id);
    state.profileName = (user.user_metadata && user.user_metadata.name) || (user.email || "").split("@")[0];
    try {
      const profile = await window.API.getProfile();
      if (profile) {
        state.profile = profile;
        state.currency = profile.base_currency === "KHR" ? "KHR" : "USD";
        state.rate = Number(profile.khr_per_usd) || 4100;
        // keep Telegram alert language in step with the app language
        if (profile.alert_lang !== Prefs.lang) window.API.updateProfile({ alert_lang: Prefs.lang }).catch(() => {});
        if (profile.name) state.profileName = profile.name;
      }
    } catch (e) { /* profile may not exist yet */ }

    if (!state.inited) {
      state.inited = true;
      window.Prefs.onChange(() => {
        if (state.profile && state.profile.alert_lang !== Prefs.lang) { state.profile.alert_lang = Prefs.lang; window.API.updateProfile({ alert_lang: Prefs.lang }).catch(() => {}); }
        if (!$("app").classList.contains("hidden")) route();
      });
      window.onhashchange = route;
    }
    if (!location.hash) location.hash = "#/dashboard";
    route();
  }

  return { init };
})();
