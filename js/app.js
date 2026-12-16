// ============================================================
// MyMoney — app (router, screens, actions)
// ============================================================

window.App = (function () {
  const screenEl = document.getElementById("screen");
  const titleEl = document.getElementById("screenTitle");
  const addBtn = document.getElementById("addBtn");
  const tabbar = document.getElementById("tabbar");

  const state = { user: null, currency: "USD", categories: [], reportRange: "month" };

  // ---------- helpers ----------
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function money(n, signed = false) {
    const v = Number(n || 0);
    let s;
    try {
      s = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: state.currency,
        minimumFractionDigits: 2
      }).format(Math.abs(v));
    } catch (e) {
      s = "$" + Math.abs(v).toFixed(2);
    }
    if (signed) return (v >= 0 ? "+" : "-") + s;
    return (v < 0 ? "-" : "") + s;
  }

  const fmtDate = (iso) =>
    new Date(iso + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });

  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add("hidden"), 2200);
  }

  const spinner = () => { screenEl.innerHTML = '<div class="spinner"></div>'; };
  const catColor = (c) => (c && c.color) || "#6B7280";
  const tint = (hex) => hex + "22";
  const avatar = (name, color) =>
    `<div class="ic" style="background:${tint(color)};color:${color}">${esc((name || "?").trim().charAt(0).toUpperCase())}</div>`;

  // ---------- modal ----------
  const modalRoot = document.getElementById("modalRoot");
  const modalEl = document.getElementById("modal");
  function openModal(html) {
    modalEl.innerHTML = html;
    modalRoot.classList.remove("hidden");
  }
  function closeModal() {
    modalRoot.classList.add("hidden");
    modalEl.innerHTML = "";
  }
  document.getElementById("modalBackdrop").addEventListener("click", closeModal);

  function optionList(items, valueKey, labelKey, selected) {
    return items
      .map((i) => `<option value="${esc(i[valueKey])}"${i[valueKey] === selected ? " selected" : ""}>${esc(i[labelKey])}</option>`)
      .join("");
  }

  // ---------- routing ----------
  const ROUTES = {
    dashboard: { title: "Dashboard", tab: "dashboard", add: "transaction", render: renderDashboard },
    accounts: { title: "Accounts", tab: "accounts", add: "account", render: renderAccounts },
    transactions: { title: "Transactions", tab: "transactions", add: "transaction", render: renderTransactions },
    budgets: { title: "Budgets", tab: "budgets", add: null, render: renderBudgets },
    goals: { title: "Goals & savings", tab: "goals", add: "goal", render: renderGoals },
    bills: { title: "Bills & subscriptions", tab: "more", add: "bill", render: renderBills },
    debts: { title: "Debts & loans", tab: "more", add: "debt", render: renderDebts },
    reports: { title: "Reports & insights", tab: "more", add: null, render: renderReports },
    settings: { title: "Settings", tab: "more", add: null, render: renderSettings },
    more: { title: "More", tab: "more", add: null, render: renderMore }
  };

  function currentRoute() {
    const key = (location.hash.replace("#/", "") || "dashboard").split("?")[0];
    return ROUTES[key] ? key : "dashboard";
  }

  async function route() {
    const key = currentRoute();
    const r = ROUTES[key];
    titleEl.textContent = r.title;
    if (window.TG) window.TG.syncBackButton(key);

    [...tabbar.querySelectorAll("a")].forEach((a) =>
      a.classList.toggle("active", a.dataset.tab === r.tab));

    if (r.add) {
      addBtn.style.display = "flex";
      addBtn.onclick = () => openAdd(r.add);
    } else {
      addBtn.style.display = "none";
    }

    spinner();
    try {
      await r.render();
    } catch (err) {
      screenEl.innerHTML = `<div class="empty">Couldn't load this screen.<br><small>${esc(err.message || err)}</small></div>`;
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
    const period = window.API.monthStart();
    const [accounts, txns, budgets, bills] = await Promise.all([
      window.API.listAccounts(),
      window.API.listTransactions({ from: period, limit: 500 }),
      window.API.listBudgets(period),
      window.API.listBills()
    ]);
    const recent = await window.API.listTransactions({ limit: 5 });
    const upcoming = bills.map((b) => ({ b, i: billDueInfo(b) }))
      .filter((x) => !x.i.postedThisMonth && x.i.diffDays <= 7)
      .sort((a, b) => a.i.diffDays - b.i.diffDays).slice(0, 3);

    const netWorth = accounts.reduce((s, a) => s + Number(a.balance), 0);
    const income = txns.filter((t) => t.amount > 0).reduce((s, t) => s + Number(t.amount), 0);
    const spending = txns.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(Number(t.amount)), 0);

    // daily spending this month (chart)
    const nowD = new Date();
    const dim = new Date(nowD.getFullYear(), nowD.getMonth() + 1, 0).getDate();
    const todayN = nowD.getDate();
    const daily = Array(dim).fill(0);
    txns.filter((t) => t.amount < 0).forEach((t) => {
      const d = parseInt(t.occurred_on.slice(8, 10), 10);
      if (d >= 1 && d <= dim) daily[d - 1] += Math.abs(Number(t.amount));
    });
    const maxD = Math.max(1, ...daily);
    const bw = 300 / dim;
    const dayBars = daily.map((v, i) => {
      const h = v > 0 ? Math.max(2, (v / maxD) * 78) : 0;
      const color = i + 1 === todayN ? "#3D5AF1" : i + 1 > todayN ? "#E4E7EE" : "#9DB0F7";
      return `<rect x="${(10 + i * bw + 1).toFixed(1)}" y="${(88 - h).toFixed(1)}" width="${Math.max(bw - 2, 1).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${color}"><title>Day ${i + 1}: ${money(v)}</title></rect>`;
    }).join("");
    const avgPerDay = spending / Math.max(1, todayN);
    const tickDays = [1, Math.ceil(dim / 2), dim];
    const dayTicks = tickDays.map((d) =>
      `<text x="${(10 + (d - 1) * bw + bw / 2).toFixed(1)}" y="104" text-anchor="middle" font-size="10" fill="#6B7280" font-family="Inter,sans-serif">${d}</text>`).join("");

    // spending per category this month
    const spentByCat = {};
    txns.filter((t) => t.amount < 0 && t.category_id).forEach((t) => {
      spentByCat[t.category_id] = (spentByCat[t.category_id] || 0) + Math.abs(Number(t.amount));
    });
    const topBudgets = budgets
      .filter((b) => Number(b.amount) > 0)
      .map((b) => ({ ...b, spent: spentByCat[b.category_id] || 0 }))
      .sort((a, b) => b.spent / b.amount - a.spent / a.amount)
      .slice(0, 3);

    screenEl.innerHTML = `
      <div class="hero">
        <div class="l">Net worth</div>
        <div class="v">${money(netWorth)}</div>
        <div class="d">${accounts.length} account${accounts.length === 1 ? "" : "s"}</div>
      </div>
      <div class="stat-grid" style="margin-bottom:20px">
        <div class="stat"><div class="l">Income · this month</div><div class="v pos">${money(income, true)}</div></div>
        <div class="stat"><div class="l">Spending · this month</div><div class="v">${money(spending)}</div></div>
      </div>

      <div class="card" style="margin-bottom:20px">
        <div class="row-between" style="margin-bottom:8px">
          <span style="font-size:13px;font-weight:700">Daily spending</span>
          <span class="muted" style="font-size:12px">Avg ${money(avgPerDay)} / day</span>
        </div>
        <svg viewBox="0 0 320 110" style="width:100%;height:auto;display:block" role="img" aria-label="Spending per day this month">
          <line x1="10" y1="88" x2="310" y2="88" stroke="#ECEEF3" stroke-width="1"/>
          ${dayBars}${dayTicks}
        </svg>
      </div>

      ${topBudgets.length ? `
      <div class="row-between"><span class="section-label" style="margin-top:0">This month's budget</span><a class="link" href="#/budgets">View all</a></div>
      <div class="card">${topBudgets.map(budgetBar).join("")}</div>` : ""}

      ${upcoming.length ? `<div class="row-between"><span class="section-label">Upcoming bills</span><a class="link" href="#/bills">All bills</a></div>
      <div class="list">${upcoming.map(({ b, i }) => `
        <div class="item"><div class="ic" style="background:${i.cls === "r" ? "#FCEBEC" : "#FBF0E2"};color:${i.cls === "r" ? "#E5484D" : "#9A5B08"}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v3M16 2v3M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/></svg></div>
          <div class="mid"><div class="t">${esc(b.name)}</div><div class="s">Due ${i.dueLabel}</div></div>
          <div class="amt">${money(b.amount)}</div><span class="badge ${i.cls}" style="margin-left:8px">${i.status}</span>
        </div>`).join("")}</div>` : ""}
      <div class="row-between"><span class="section-label">Recent activity</span><a class="link" href="#/transactions">See all</a></div>
      ${recent.length ? `<div class="list">${recent.map(txnItem).join("")}</div>`
        : `<div class="empty">No transactions yet. Tap + to add one.</div>`}
    `;
    bindDeletes();
  }

  function budgetBar(b) {
    const amt = Number(b.amount), spent = Number(b.spent || 0);
    const pct = amt > 0 ? Math.round((spent / amt) * 100) : 0;
    const color = pct >= 100 ? "#E5484D" : pct >= 85 ? "#E8912B" : catColor(b.category);
    const over = pct >= 85;
    return `<div class="bar">
      <div class="bar-top"><span><span class="dot" style="background:${catColor(b.category)}"></span>${esc(b.category ? b.category.name : "—")}</span>
      <span class="${over ? "danger" : "muted"}">${money(spent)} / ${money(amt)}</span></div>
      <div class="track"><div class="fill" style="width:${Math.min(pct, 100)}%;background:${color}"></div></div>
    </div>`;
  }

  function txnItem(t) {
    const inc = Number(t.amount) >= 0;
    const color = inc ? "#15A26B" : catColor(t.category);
    const sub = [t.category ? t.category.name : "Uncategorized", t.account ? t.account.name : "—"].join(" · ");
    return `<div class="item">
      ${avatar(t.category ? t.category.name : t.name, color)}
      <div class="mid"><div class="t">${esc(t.name)}</div><div class="s">${esc(sub)} · ${fmtDate(t.occurred_on)}</div></div>
      <div class="amt ${inc ? "pos" : ""}">${money(t.amount, true)}</div>
      <button class="del" data-del-txn="${esc(t.id)}" aria-label="Delete">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M6 7l1 13h10l1-13"/></svg>
      </button>
    </div>`;
  }

  async function renderAccounts() {
    const [accounts, transfers] = await Promise.all([window.API.listAccounts(), window.API.listTransfers(8)]);
    const assets = accounts.filter((a) => a.balance >= 0).reduce((s, a) => s + Number(a.balance), 0);
    const debt = accounts.filter((a) => a.balance < 0).reduce((s, a) => s + Math.abs(Number(a.balance)), 0);
    const typeLabel = { bank: "Bank account", card: "Credit card", cash: "Cash", ewallet: "E-wallet" };

    screenEl.innerHTML = `
      <div class="stat-grid" style="margin-bottom:22px">
        <div class="stat"><div class="l">Total assets</div><div class="v pos">${money(assets)}</div></div>
        <div class="stat"><div class="l">Total debt</div><div class="v danger">${money(debt)}</div></div>
      </div>
      <div class="section-label" style="margin-top:0">Your accounts</div>
      ${accounts.length ? `<div class="list">${accounts.map((a) => {
        const neg = Number(a.balance) < 0;
        const color = neg ? "#E5484D" : a.type === "cash" ? "#E8912B" : a.type === "ewallet" ? "#3D5AF1" : "#15A26B";
        return `<div class="item">
          ${avatar(a.name, color)}
          <div class="mid"><div class="t">${esc(a.name)}</div><div class="s">${typeLabel[a.type] || a.type}</div></div>
          <div class="amt ${neg ? "danger" : ""}">${money(a.balance)}</div>
          <button class="del" data-del-acc="${esc(a.id)}" aria-label="Delete">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M6 7l1 13h10l1-13"/></svg>
          </button>
        </div>`;
      }).join("")}</div>` : `<div class="empty">No accounts yet. Tap + to add one.</div>`}
      <div style="display:flex;gap:10px;margin-top:16px">
        <a class="add-ghost" id="addAccountGhost" style="margin-top:0;flex:1">+ Add account</a>
        <a class="add-ghost" id="transferGhost" style="margin-top:0;flex:1">Transfer</a>
      </div>
      ${transfers.length ? `<div class="section-label">Recent transfers</div><div class="list">${transfers.map(transferItem).join("")}</div>` : ""}
    `;
    document.getElementById("addAccountGhost").onclick = modalAccount;
    document.getElementById("transferGhost").onclick = modalTransfer;
    bindDeletes();
  }

  async function renderTransactions() {
    const txns = await window.API.listTransactions({ limit: 200 });
    let html = `<div class="chips">
      <span class="chip on">All</span><span class="chip">Income</span><span class="chip">Expense</span>
    </div>`;
    if (!txns.length) {
      html += `<div class="empty">No transactions yet. Tap + to add one.</div>`;
    } else {
      const groups = {};
      txns.forEach((t) => { (groups[t.occurred_on] = groups[t.occurred_on] || []).push(t); });
      Object.keys(groups).sort().reverse().forEach((date) => {
        html += `<div class="date-label">${fmtDate(date)}</div><div class="list">${groups[date].map(txnItem).join("")}</div>`;
      });
    }
    screenEl.innerHTML = html;
    bindDeletes();
  }

  async function renderBudgets() {
    const period = window.API.monthStart();
    const [cats, budgets, txns] = await Promise.all([
      window.API.listCategories(),
      window.API.listBudgets(period),
      window.API.listTransactions({ from: period, limit: 500 })
    ]);
    const expenseCats = cats.filter((c) => c.kind === "expense");
    const budgetMap = {};
    budgets.forEach((b) => { budgetMap[b.category_id] = Number(b.amount); });
    const spentByCat = {};
    txns.filter((t) => t.amount < 0 && t.category_id).forEach((t) => {
      spentByCat[t.category_id] = (spentByCat[t.category_id] || 0) + Math.abs(Number(t.amount));
    });

    const totalBudget = Object.values(budgetMap).reduce((s, n) => s + n, 0);
    const totalSpent = expenseCats.reduce((s, c) => s + (spentByCat[c.id] || 0), 0);
    const remaining = totalBudget - totalSpent;
    const pct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;
    const monthName = new Date().toLocaleDateString("en-US", { month: "long" });

    screenEl.innerHTML = `
      <div class="card" style="margin-bottom:20px">
        <div class="row-between" style="align-items:flex-end;margin-bottom:14px">
          <div><div class="muted" style="font-size:12.5px;margin-bottom:5px">${monthName} · spent of ${money(totalBudget)}</div>
          <div style="font-size:26px;font-weight:700;letter-spacing:-0.5px">${money(totalSpent)}</div></div>
          <div style="text-align:right"><div class="muted" style="font-size:12.5px;margin-bottom:5px">Remaining</div>
          <div style="font-size:18px;font-weight:700" class="${remaining < 0 ? "danger" : "pos"}">${money(remaining)}</div></div>
        </div>
        <div class="track" style="height:10px"><div class="fill" style="width:${Math.min(pct, 100)}%;background:${pct >= 100 ? "#E5484D" : "#3D5AF1"}"></div></div>
        <div class="muted" style="font-size:12px;margin-top:8px">${pct}% used</div>
      </div>
      <div class="section-label" style="margin-top:0">By category — tap to set</div>
      <div class="card">
        ${expenseCats.map((c) => {
          const amt = budgetMap[c.id] || 0, spent = spentByCat[c.id] || 0;
          const p = amt > 0 ? Math.round((spent / amt) * 100) : 0;
          const color = amt === 0 ? "#D6DAE0" : p >= 100 ? "#E5484D" : p >= 85 ? "#E8912B" : c.color;
          return `<div class="bar" data-budget-cat="${esc(c.id)}" style="cursor:pointer">
            <div class="bar-top"><span><span class="dot" style="background:${c.color}"></span>${esc(c.name)}</span>
            <span class="muted">${amt ? `${money(spent)} / ${money(amt)}` : "Set budget"}</span></div>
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

  async function renderGoals() {
    const goals = await window.API.listGoals();
    if (!goals.length) {
      screenEl.innerHTML = `<div class="empty">No goals yet. Tap + to set a savings goal.</div>
        <a class="add-ghost" id="addGoalGhost">+ Add a new goal</a>`;
      document.getElementById("addGoalGhost").onclick = modalGoal;
      return;
    }
    const C = 2 * Math.PI * 34;
    screenEl.innerHTML = goals.map((g) => {
      const saved = Number(g.saved_amount), target = Number(g.target_amount) || 1;
      const p = Math.max(0, Math.min(1, saved / target));
      const pct = Math.round(p * 100);
      const color = g.color || "#3D5AF1";
      const off = C * (1 - p);
      let badge = `<span class="badge b">In progress</span>`;
      if (pct >= 100) badge = `<span class="badge g">Reached</span>`;
      else if (g.target_date) badge = `<span class="badge b">Target: ${new Date(g.target_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" })}</span>`;
      return `<div class="card goal-card">
        <svg class="ring" width="78" height="78" viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r="34" fill="none" stroke="#EDEFF3" stroke-width="9"/>
          <circle cx="42" cy="42" r="34" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 42 42)"/>
          <text x="42" y="47" text-anchor="middle" font-size="16" font-weight="700" fill="#15192C" font-family="Inter,sans-serif">${pct}%</text>
        </svg>
        <div style="flex:1;min-width:0">
          <div class="t" style="font-size:15.5px;font-weight:700;margin-bottom:3px">${esc(g.name)}</div>
          <div class="muted" style="font-size:13px;margin-bottom:8px">${money(saved)} of ${money(target)}</div>
          ${badge}
        </div>
        <button class="icon-btn ghost" data-add-funds="${esc(g.id)}" aria-label="Add funds">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>
        </button>
      </div>`;
    }).join("") + `<a class="add-ghost" id="addGoalGhost">+ Add a new goal</a>`;

    document.getElementById("addGoalGhost").onclick = modalGoal;
    screenEl.querySelectorAll("[data-add-funds]").forEach((b) => {
      b.onclick = () => {
        const g = goals.find((x) => x.id === b.dataset.addFunds);
        modalAddFunds(g);
      };
    });
  }

  async function renderBills() {
    const bills = await window.API.listBills();
    const info = bills.map((b) => ({ b, i: billDueInfo(b) }));
    const dueCount = info.filter((x) => !x.i.postedThisMonth && x.i.diffDays <= 7).length;
    screenEl.innerHTML = `
      <div class="stat-grid" style="margin-bottom:20px">
        <div class="stat"><div class="l">Monthly recurring</div><div class="v">${money(bills.reduce((s, b) => s + Number(b.amount), 0))}</div></div>
        <div class="stat"><div class="l">Due within 7 days</div><div class="v ${dueCount ? "danger" : ""}">${dueCount}</div></div>
      </div>
      ${bills.length ? `<div class="list">${info.map(({ b, i }) => `
        <div class="item">${avatar(b.name, "#3D5AF1")}
          <div class="mid"><div class="t">${esc(b.name)}</div><div class="s">Due ${i.dueLabel} · <span class="badge ${i.cls}">${i.status}</span></div>
            <button class="link" data-toggle-auto="${esc(b.id)}" style="font-size:12px;padding:4px 0 0">${b.auto_post ? "Auto-post: on" : "Auto-post: off"}</button></div>
          <div class="amt">${money(b.amount)}</div>
          ${i.postedThisMonth ? "" : `<button class="icon-btn ghost" data-post-bill="${esc(b.id)}" aria-label="Log payment" title="Log as paid this month"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></button>`}
          <button class="del" data-del-bill="${esc(b.id)}" aria-label="Delete"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M6 7l1 13h10l1-13"/></svg></button>
        </div>`).join("")}</div>` : `<div class="empty">No bills yet. Tap + to add a recurring bill.</div>`}
      <a class="add-ghost" id="addBillGhost">+ Add a recurring bill</a>
      <p class="muted" style="font-size:12px;text-align:center;margin-top:12px">Tap the check to log a bill now. Bills with auto-post on are logged for you on their due date.</p>
    `;
    document.getElementById("addBillGhost").onclick = modalBill;
    bindPostBills(bills);
    screenEl.querySelectorAll("[data-toggle-auto]").forEach((btn) => {
      btn.onclick = async () => {
        const b = bills.find((x) => x.id === btn.dataset.toggleAuto);
        if (!b) return;
        if (!b.auto_post && !b.account_id) { toast("This bill needs a Pay-from account first"); return; }
        try {
          await window.API.updateBill(b.id, { auto_post: !b.auto_post });
          toast(b.auto_post ? "Auto-post off" : "Auto-post on"); route();
        } catch (e) { toast(e.message || "Couldn't update"); }
      };
    });
    bindDeletes();
  }

  async function renderDebts() {
    const debts = await window.API.listDebts();
    screenEl.innerHTML = `
      <div class="stat-grid" style="margin-bottom:20px">
        <div class="stat"><div class="l">Total owed</div><div class="v danger">${money(debts.reduce((s, d) => s + Number(d.balance), 0))}</div></div>
        <div class="stat"><div class="l">Min. monthly</div><div class="v">${money(debts.reduce((s, d) => s + Number(d.min_payment), 0))}</div></div>
      </div>
      ${debts.length ? `<div class="list">${debts.map((d) => `
        <div class="item">${avatar(d.name, "#E5484D")}
          <div class="mid"><div class="t">${esc(d.name)}</div><div class="s">${Number(d.apr) ? d.apr + "% APR" : "No interest"}${Number(d.min_payment) ? " · min " + money(d.min_payment) : ""}</div></div>
          <div class="amt danger">${money(d.balance)}</div>
          <button class="del" data-del-debt="${esc(d.id)}" aria-label="Delete"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M6 7l1 13h10l1-13"/></svg></button>
        </div>`).join("")}</div>` : `<div class="empty">No debts tracked. Tap + to add a loan or card balance.</div>`}
      <a class="add-ghost" id="addDebtGhost">+ Add a debt</a>
    `;
    document.getElementById("addDebtGhost").onclick = modalDebt;
    bindDeletes();
  }

  async function renderReports() {
    const range = state.reportRange || "month";
    const win = reportWindow(range);
    const now = new Date();
    const sixStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const sixIso = `${sixStart.getFullYear()}-${String(sixStart.getMonth() + 1).padStart(2, "0")}-01`;
    const startIso = win.fromIso < sixIso ? win.fromIso : sixIso;
    const txns = await window.API.listTransactions({ from: startIso, limit: 5000 });

    // ----- spending by category for the selected range (donut) -----
    const byCat = {};
    txns.filter((t) => t.occurred_on >= win.fromIso && (!win.toIso || t.occurred_on <= win.toIso) && t.amount < 0).forEach((t) => {
      const key = t.category_id || "none";
      if (!byCat[key]) byCat[key] = { name: t.category ? t.category.name : "Uncategorized", color: t.category ? t.category.color : "#6B7280", amt: 0 };
      byCat[key].amt += Math.abs(Number(t.amount));
    });
    const segs = Object.values(byCat).sort((a, b) => b.amt - a.amt);
    const total = segs.reduce((s, g) => s + g.amt, 0);

    const R = 70, Cx = 80, Cy = 80;
    let acc = 0;
    const arcs = total > 0 ? segs.map((g) => {
      const frac = g.amt / total;
      const a0 = acc * 2 * Math.PI - Math.PI / 2; acc += frac;
      const a1 = acc * 2 * Math.PI - Math.PI / 2;
      const x0 = Cx + R * Math.cos(a0), y0 = Cy + R * Math.sin(a0);
      const x1 = Cx + R * Math.cos(a1), y1 = Cy + R * Math.sin(a1);
      const large = frac > 0.5 ? 1 : 0;
      return `<path d="M${Cx} ${Cy} L${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z" fill="${g.color}"/>`;
    }).join("") : "";
    // ----- last 6 months: income vs expense (bars) -----
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleDateString("en-US", { month: "short" }), inc: 0, exp: 0 });
    }
    txns.forEach((t) => {
      const m = months.find((x) => x.key === t.occurred_on.slice(0, 7));
      if (!m) return;
      if (t.amount > 0) m.inc += Number(t.amount); else m.exp += Math.abs(Number(t.amount));
    });
    const maxV = Math.max(1, ...months.map((m) => Math.max(m.inc, m.exp)));
    const gw = 320 / months.length, base = 150, maxH = 118;
    const bars = months.map((m, i) => {
      const x = i * gw + gw / 2;
      const ih = (m.inc / maxV) * maxH, eh = (m.exp / maxV) * maxH;
      return `<rect x="${(x - 15).toFixed(1)}" y="${(base - ih).toFixed(1)}" width="12" height="${ih.toFixed(1)}" rx="2" fill="#15A26B"/>
        <rect x="${(x + 3).toFixed(1)}" y="${(base - eh).toFixed(1)}" width="12" height="${eh.toFixed(1)}" rx="2" fill="#E5484D"/>
        <text x="${x.toFixed(1)}" y="165" text-anchor="middle" font-size="10" fill="#6B7280" font-family="Inter,sans-serif">${m.label}</text>`;
    }).join("");

    const ranges = [["month", "This month"], ["last", "Last month"], ["3m", "3 months"], ["6m", "6 months"], ["year", "This year"]];
    screenEl.innerHTML = `
      <div class="chips">${ranges.map(([k, l]) => `<span class="chip ${k === range ? "on" : ""}" data-range="${k}">${l}</span>`).join("")}</div>
      <div class="section-label" style="margin-top:4px">Spending by category · ${win.label}</div>
      <div class="card" style="margin-bottom:20px">
        ${total > 0 ? `
        <div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">
          <svg width="160" height="160" viewBox="0 0 160 160" aria-hidden="true">
            ${arcs}<circle cx="80" cy="80" r="46" fill="#fff"/>
            <text x="80" y="74" text-anchor="middle" font-size="11" fill="#6B7280" font-family="Inter,sans-serif">Total</text>
            <text x="80" y="92" text-anchor="middle" font-size="15" font-weight="700" fill="#15192C" font-family="Inter,sans-serif">${money(total)}</text>
          </svg>
          <div style="flex:1;min-width:150px">
            ${segs.map((g) => `<div style="display:flex;align-items:center;gap:8px;margin-bottom:9px;font-size:13px">
              <span class="dot" style="background:${g.color};margin:0"></span>${esc(g.name)}
              <b style="margin-left:auto">${money(g.amt)}</b>
              <span class="muted" style="width:40px;text-align:right">${Math.round(g.amt / total * 100)}%</span></div>`).join("")}
          </div>
        </div>` : `<div class="empty">No spending recorded this month yet.</div>`}
      </div>

      <div class="section-label">Income vs expense · last 6 months</div>
      <div class="card">
        <svg width="100%" height="180" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Income versus expense over the last six months">${bars}</svg>
        <div style="display:flex;gap:18px;font-size:12px;color:var(--muted);margin-top:8px">
          <span><span class="dot" style="background:#15A26B"></span>Income</span>
          <span><span class="dot" style="background:#E5484D"></span>Expense</span>
        </div>
      </div>

      <a class="add-ghost" id="exportBtn">Export transactions (CSV)</a>
    `;
    document.getElementById("exportBtn").onclick = exportCSV;
    screenEl.querySelectorAll("[data-range]").forEach((c) => c.onclick = () => { state.reportRange = c.dataset.range; renderReports(); });
  }

  async function exportCSV() {
    // Telegram's in-app browser can't save downloads: open the full site instead.
    if (window.TG && window.TG.inTelegram) {
      toast("Opening in your browser to export…");
      window.TG.openExternal(location.href.split("#")[0] + "#/reports");
      return;
    }
    try {
      const rows = await window.API.listTransactions({ limit: 5000 });
      const head = ["Date", "Description", "Category", "Account", "Amount"];
      const lines = [head].concat(rows.map((t) => [
        t.occurred_on, t.name, t.category ? t.category.name : "", t.account ? t.account.name : "", t.amount
      ]));
      const csv = lines.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "mymoney-transactions.csv"; a.click();
      URL.revokeObjectURL(url);
      toast("Exported CSV");
    } catch (e) { toast(e.message || "Couldn't export"); }
  }

  function renderMore() {
    const link = (href, label, sub) => `<a href="${href}" class="set-row"><div class="k">${label}<small>${sub}</small></div>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A4ABB8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></a>`;
    screenEl.innerHTML = `
      <div class="card" style="margin-top:8px">
        ${link("#/bills", "Bills & subscriptions", "Recurring payments and reminders")}
        ${link("#/debts", "Debts & loans", "Balances and payoff")}
        ${link("#/reports", "Reports & insights", "Spending breakdown and trends")}
        ${link("#/settings", "Settings", "Profile, currency, categories")}
      </div>
      <div style="margin-top:20px"><button class="btn-outline" id="signOutBtn">Sign out</button></div>
    `;
    document.getElementById("signOutBtn").onclick = () => window.Auth.signOut();
  }

  async function renderSettings() {
    const [profile, cats] = await Promise.all([window.API.getProfile(), window.API.listCategories()]);
    state.currency = profile.base_currency || state.currency;
    const currencies = ["USD", "KHR", "EUR", "GBP", "THB", "JPY", "SGD"];
    screenEl.innerHTML = `
      <div class="card" style="margin-top:8px">
        <div class="field"><label for="setName">Name</label><input id="setName" value="${esc(profile.name || "")}"></div>
        <div class="field"><label for="setCur">Base currency</label><select id="setCur">${currencies.map((c) => `<option${c === state.currency ? " selected" : ""}>${c}</option>`).join("")}</select></div>
        <button class="btn-primary" id="saveProfile">Save</button>
      </div>
      <div class="section-label">Categories</div>
      <div class="card">
        ${cats.map((c) => `<div class="set-row"><div class="k"><span class="dot" style="background:${c.color}"></span>${esc(c.name)} <small>${c.kind}</small></div></div>`).join("")}
      </div>
      <a class="add-ghost" id="addCatGhost">+ Add a category</a>
    `;
    document.getElementById("saveProfile").onclick = async () => {
      try {
        const name = document.getElementById("setName").value.trim();
        const cur = document.getElementById("setCur").value;
        await window.API.updateProfile({ name, base_currency: cur });
        state.currency = cur;
        toast("Saved");
      } catch (e) { toast(e.message || "Couldn't save"); }
    };
    document.getElementById("addCatGhost").onclick = modalCategory;
  }

  // ========================================================
  // MODALS (create / edit)
  // ========================================================
  function fieldRow(id, label, type = "text", value = "", extra = "") {
    return `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(value)}" ${extra}></div>`;
  }

  async function modalTransaction() {
    const [accounts, cats] = await Promise.all([window.API.listAccounts(), window.API.listCategories()]);
    if (!accounts.length) { toast("Add an account first"); location.hash = "#/accounts"; return; }
    let kind = "expense";
    openModal(`
      <h3>Add transaction</h3>
      <div class="seg" id="txnSeg">
        <button type="button" data-k="expense" class="on">Expense</button>
        <button type="button" data-k="income">Income</button>
      </div>
      ${fieldRow("txnName", "Description", "text", "", 'placeholder="e.g. Groceries"')}
      ${fieldRow("txnAmount", "Amount", "number", "", 'step="0.01" min="0" placeholder="0.00"')}
      <div class="row2">
        <div class="field"><label for="txnAcc">Account</label><select id="txnAcc">${optionList(accounts, "id", "name")}</select></div>
        <div class="field"><label for="txnCat">Category</label><select id="txnCat">${optionList(cats, "id", "name")}</select></div>
      </div>
      ${fieldRow("txnDate", "Date", "date", new Date().toISOString().slice(0, 10))}
      <div class="modal-actions"><button class="btn-cancel" id="mCancel">Cancel</button><button class="btn-primary" id="mSave">Add</button></div>
    `);
    const seg = document.getElementById("txnSeg");
    seg.querySelectorAll("button").forEach((b) => b.onclick = () => {
      kind = b.dataset.k;
      seg.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      // default category to matching kind
      const cat = cats.find((c) => c.kind === kind);
      if (cat) document.getElementById("txnCat").value = cat.id;
    });
    document.getElementById("mCancel").onclick = closeModal;
    document.getElementById("mSave").onclick = async () => {
      const name = document.getElementById("txnName").value.trim();
      const amtRaw = parseFloat(document.getElementById("txnAmount").value);
      if (!name || !(amtRaw > 0)) { toast("Enter a description and amount"); return; }
      const amount = kind === "income" ? Math.abs(amtRaw) : -Math.abs(amtRaw);
      try {
        await window.API.addTransaction({
          name, amount,
          account_id: document.getElementById("txnAcc").value,
          category_id: document.getElementById("txnCat").value,
          occurred_on: document.getElementById("txnDate").value
        });
        closeModal(); toast("Transaction added"); route();
      } catch (e) { toast(e.message || "Couldn't save"); }
    };
  }

  function modalAccount() {
    openModal(`
      <h3>Add account</h3>
      ${fieldRow("accName", "Name", "text", "", 'placeholder="e.g. ABA Savings"')}
      <div class="field"><label for="accType">Type</label><select id="accType">
        <option value="bank">Bank account</option><option value="card">Credit card</option>
        <option value="cash">Cash</option><option value="ewallet">E-wallet</option></select></div>
      ${fieldRow("accBal", "Current balance", "number", "", 'step="0.01" placeholder="0.00"')}
      <div class="modal-actions"><button class="btn-cancel" id="mCancel">Cancel</button><button class="btn-primary" id="mSave">Add</button></div>
    `);
    document.getElementById("mCancel").onclick = closeModal;
    document.getElementById("mSave").onclick = async () => {
      const name = document.getElementById("accName").value.trim();
      if (!name) { toast("Enter a name"); return; }
      try {
        await window.API.addAccount({
          name,
          type: document.getElementById("accType").value,
          opening_balance: parseFloat(document.getElementById("accBal").value) || 0
        });
        closeModal(); toast("Account added"); route();
      } catch (e) { toast(e.message || "Couldn't save"); }
    };
  }

  function modalGoal() {
    openModal(`
      <h3>New goal</h3>
      ${fieldRow("goalName", "Goal name", "text", "", 'placeholder="e.g. Emergency fund"')}
      <div class="row2">${fieldRow("goalTarget", "Target amount", "number", "", 'step="0.01" min="0" placeholder="0.00"')}${fieldRow("goalSaved", "Saved so far", "number", "0", 'step="0.01" min="0"')}</div>
      ${fieldRow("goalDate", "Target date (optional)", "date")}
      <div class="modal-actions"><button class="btn-cancel" id="mCancel">Cancel</button><button class="btn-primary" id="mSave">Add</button></div>
    `);
    document.getElementById("mCancel").onclick = closeModal;
    document.getElementById("mSave").onclick = async () => {
      const name = document.getElementById("goalName").value.trim();
      const target = parseFloat(document.getElementById("goalTarget").value);
      if (!name || !(target > 0)) { toast("Enter a name and target"); return; }
      try {
        await window.API.addGoal({
          name, target_amount: target,
          saved_amount: parseFloat(document.getElementById("goalSaved").value) || 0,
          target_date: document.getElementById("goalDate").value || null
        });
        closeModal(); toast("Goal added"); route();
      } catch (e) { toast(e.message || "Couldn't save"); }
    };
  }

  function modalAddFunds(g) {
    openModal(`
      <h3>Add to “${esc(g.name)}”</h3>
      <p class="muted" style="margin-bottom:16px;font-size:13.5px">${money(g.saved_amount)} of ${money(g.target_amount)} saved</p>
      ${fieldRow("fundAmt", "Amount to add", "number", "", 'step="0.01" min="0" placeholder="0.00"')}
      <div class="modal-actions"><button class="btn-cancel" id="mCancel">Cancel</button><button class="btn-primary" id="mSave">Add</button></div>
    `);
    document.getElementById("mCancel").onclick = closeModal;
    document.getElementById("mSave").onclick = async () => {
      const add = parseFloat(document.getElementById("fundAmt").value);
      if (!(add > 0)) { toast("Enter an amount"); return; }
      try {
        await window.API.updateGoal(g.id, { saved_amount: Number(g.saved_amount) + add });
        closeModal(); toast("Added to goal"); route();
      } catch (e) { toast(e.message || "Couldn't save"); }
    };
  }

  function modalBudget(cat, current, period) {
    openModal(`
      <h3>Budget — ${esc(cat.name)}</h3>
      <p class="muted" style="margin-bottom:16px;font-size:13.5px">Monthly limit for ${new Date(period + "T00:00:00").toLocaleDateString("en-US", { month: "long" })}</p>
      ${fieldRow("budAmt", "Amount", "number", current || "", 'step="0.01" min="0" placeholder="0.00"')}
      <div class="modal-actions"><button class="btn-cancel" id="mCancel">Cancel</button><button class="btn-primary" id="mSave">Save</button></div>
    `);
    document.getElementById("mCancel").onclick = closeModal;
    document.getElementById("mSave").onclick = async () => {
      const amt = parseFloat(document.getElementById("budAmt").value) || 0;
      try {
        await window.API.upsertBudget(cat.id, period, amt);
        closeModal(); toast("Budget saved"); route();
      } catch (e) { toast(e.message || "Couldn't save"); }
    };
  }

  async function modalBill() {
    const [accounts, cats] = await Promise.all([window.API.listAccounts(), window.API.listCategories()]);
    const expenseCats = cats.filter((c) => c.kind === "expense");
    openModal(`
      <h3>Add recurring bill</h3>
      ${fieldRow("billName", "Name", "text", "", 'placeholder="e.g. Internet"')}
      <div class="row2">${fieldRow("billAmt", "Amount", "number", "", 'step="0.01" min="0" placeholder="0.00"')}${fieldRow("billDay", "Due day (1-31)", "number", "", 'min="1" max="31" placeholder="e.g. 19"')}</div>
      <div class="row2">
        <div class="field"><label for="billAcc">Pay from</label><select id="billAcc"><option value="">—</option>${optionList(accounts, "id", "name")}</select></div>
        <div class="field"><label for="billCat">Category</label><select id="billCat"><option value="">—</option>${optionList(expenseCats, "id", "name")}</select></div>
      </div>
      <label for="billAuto" style="display:flex;align-items:center;gap:10px;margin:2px 0 16px;font-size:14px;cursor:pointer">
        <input type="checkbox" id="billAuto" style="width:18px;height:18px;accent-color:#3D5AF1">
        <span>Auto-post on the due date<br><span class="muted" style="font-size:12px">Needs a "Pay from" account</span></span>
      </label>
      <div class="modal-actions"><button class="btn-cancel" id="mCancel">Cancel</button><button class="btn-primary" id="mSave">Add</button></div>
    `);
    document.getElementById("mCancel").onclick = closeModal;
    document.getElementById("mSave").onclick = async () => {
      const name = document.getElementById("billName").value.trim();
      const amt = parseFloat(document.getElementById("billAmt").value);
      if (!name || !(amt > 0)) { toast("Enter a name and amount"); return; }
      const accountId = document.getElementById("billAcc").value || null;
      const autoPost = document.getElementById("billAuto").checked;
      if (autoPost && !accountId) { toast("Pick a Pay-from account for auto-post"); return; }
      try {
        await window.API.addBill({
          name, amount: amt,
          due_day: parseInt(document.getElementById("billDay").value) || null,
          account_id: accountId,
          category_id: document.getElementById("billCat").value || null,
          auto_post: autoPost
        });
        closeModal(); toast("Bill added"); route();
      } catch (e) { toast(e.message || "Couldn't save"); }
    };
  }

  function modalDebt() {
    openModal(`
      <h3>Add debt</h3>
      ${fieldRow("debtName", "Name", "text", "", 'placeholder="e.g. Visa card"')}
      <div class="row2">${fieldRow("debtBal", "Balance owed", "number", "", 'step="0.01" min="0" placeholder="0.00"')}${fieldRow("debtApr", "APR %", "number", "", 'step="0.01" min="0" placeholder="0"')}</div>
      ${fieldRow("debtMin", "Min. monthly payment", "number", "", 'step="0.01" min="0" placeholder="0.00"')}
      <div class="modal-actions"><button class="btn-cancel" id="mCancel">Cancel</button><button class="btn-primary" id="mSave">Add</button></div>
    `);
    document.getElementById("mCancel").onclick = closeModal;
    document.getElementById("mSave").onclick = async () => {
      const name = document.getElementById("debtName").value.trim();
      if (!name) { toast("Enter a name"); return; }
      try {
        await window.API.addDebt({
          name,
          balance: parseFloat(document.getElementById("debtBal").value) || 0,
          apr: parseFloat(document.getElementById("debtApr").value) || 0,
          min_payment: parseFloat(document.getElementById("debtMin").value) || 0
        });
        closeModal(); toast("Debt added"); route();
      } catch (e) { toast(e.message || "Couldn't save"); }
    };
  }

  function modalCategory() {
    const colors = ["#3D5AF1", "#15A26B", "#E8912B", "#9B51C7", "#E5484D", "#C77D14", "#6B7280"];
    openModal(`
      <h3>Add category</h3>
      ${fieldRow("catName", "Name", "text", "", 'placeholder="e.g. Education"')}
      <div class="seg" id="catKind"><button type="button" data-k="expense" class="on">Expense</button><button type="button" data-k="income">Income</button></div>
      <div class="field"><label>Color</label><div id="catColors" style="display:flex;gap:10px;flex-wrap:wrap">
        ${colors.map((c, i) => `<button type="button" data-c="${c}" style="width:30px;height:30px;border-radius:50%;background:${c};border:3px solid ${i === 0 ? "#15192C" : "transparent"}"></button>`).join("")}
      </div></div>
      <div class="modal-actions"><button class="btn-cancel" id="mCancel">Cancel</button><button class="btn-primary" id="mSave">Add</button></div>
    `);
    let kind = "expense", color = colors[0];
    document.getElementById("catKind").querySelectorAll("button").forEach((b) => b.onclick = () => {
      kind = b.dataset.k; b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    });
    document.getElementById("catColors").querySelectorAll("button").forEach((b) => b.onclick = () => {
      color = b.dataset.c; b.parentElement.querySelectorAll("button").forEach((x) => x.style.borderColor = "transparent"); b.style.borderColor = "#15192C";
    });
    document.getElementById("mCancel").onclick = closeModal;
    document.getElementById("mSave").onclick = async () => {
      const name = document.getElementById("catName").value.trim();
      if (!name) { toast("Enter a name"); return; }
      try { await window.API.addCategory({ name, kind, color }); closeModal(); toast("Category added"); route(); }
      catch (e) { toast(e.message || "Couldn't save"); }
    };
  }

  // ---------- phase-2 helpers ----------
  function billDueInfo(b) {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const dim = new Date(y, m + 1, 0).getDate();
    const day = Math.min(b.due_day || 1, dim);
    const due = new Date(y, m, day);
    const today = new Date(y, m, now.getDate());
    const diffDays = Math.round((due - today) / 86400000);
    const postedThisMonth = b.last_posted && b.last_posted >= window.API.monthStart();
    let status = "Upcoming", cls = "b";
    if (postedThisMonth) { status = "Logged"; cls = "g"; }
    else if (diffDays < 0) { status = "Overdue"; cls = "r"; }
    else if (diffDays === 0) { status = "Due today"; cls = "a"; }
    else if (diffDays <= 7) { status = `Due in ${diffDays}d`; cls = "a"; }
    return { due, day, diffDays, postedThisMonth, status, cls,
      dueLabel: due.toLocaleDateString("en-US", { month: "short", day: "numeric" }) };
  }

  function reportWindow(range) {
    const now = new Date(), y = now.getFullYear(), m = now.getMonth();
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    let from, to = null, label;
    if (range === "last") { from = new Date(y, m - 1, 1); to = new Date(y, m, 0); label = "Last month"; }
    else if (range === "3m") { from = new Date(y, m - 2, 1); label = "Last 3 months"; }
    else if (range === "6m") { from = new Date(y, m - 5, 1); label = "Last 6 months"; }
    else if (range === "year") { from = new Date(y, 0, 1); label = "This year"; }
    else { from = new Date(y, m, 1); label = "This month"; }
    return { fromIso: iso(from), toIso: to ? iso(to) : null, label };
  }

  function transferItem(t) {
    return `<div class="item">
      <div class="ic" style="background:#EAEDFE;color:#3D5AF1">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h12l-3-3M17 17H5l3 3"/></svg>
      </div>
      <div class="mid"><div class="t">${esc(t.from ? t.from.name : "—")} → ${esc(t.to ? t.to.name : "—")}</div><div class="s">Transfer · ${fmtDate(t.occurred_on)}</div></div>
      <div class="amt">${money(t.amount)}</div>
      <button class="del" data-del-transfer="${esc(t.id)}" aria-label="Delete"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M6 7l1 13h10l1-13"/></svg></button>
    </div>`;
  }

  async function modalTransfer() {
    const accounts = await window.API.listAccounts();
    if (accounts.length < 2) { toast("Add at least two accounts first"); location.hash = "#/accounts"; return; }
    openModal(`
      <h3>Transfer money</h3>
      <div class="row2">
        <div class="field"><label for="trFrom">From</label><select id="trFrom">${optionList(accounts, "id", "name")}</select></div>
        <div class="field"><label for="trTo">To</label><select id="trTo">${optionList(accounts, "id", "name")}</select></div>
      </div>
      ${fieldRow("trAmt", "Amount", "number", "", 'step="0.01" min="0" placeholder="0.00"')}
      ${fieldRow("trDate", "Date", "date", new Date().toISOString().slice(0, 10))}
      <div class="modal-actions"><button class="btn-cancel" id="mCancel">Cancel</button><button class="btn-primary" id="mSave">Transfer</button></div>
    `);
    const toSel = document.getElementById("trTo");
    if (toSel.options.length > 1) toSel.selectedIndex = 1;
    document.getElementById("mCancel").onclick = closeModal;
    document.getElementById("mSave").onclick = async () => {
      const from = document.getElementById("trFrom").value;
      const to = document.getElementById("trTo").value;
      const amt = parseFloat(document.getElementById("trAmt").value);
      if (from === to) { toast("Choose two different accounts"); return; }
      if (!(amt > 0)) { toast("Enter an amount"); return; }
      try {
        await window.API.addTransfer({ from_account_id: from, to_account_id: to, amount: amt, occurred_on: document.getElementById("trDate").value });
        closeModal(); toast("Transfer added"); route();
      } catch (e) { toast(e.message || "Couldn't save"); }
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
        if (!accts.length) { toast("Add an account first"); return; }
        accountId = accts[0].id;
      }
      const d = billDueInfo(b).due;
      const dateIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      await window.API.addTransaction({
        name: b.name, amount: -Math.abs(Number(b.amount)),
        account_id: accountId, category_id: b.category_id || null,
        occurred_on: dateIso, note: "Recurring bill"
      });
      await window.API.updateBill(b.id, { last_posted: window.API.monthStart() });
      toast("Bill logged as paid"); route();
    } catch (e) { toast(e.message || "Couldn't log bill"); }
  }

  // ---------- deletes ----------
  function bindDeletes() {
    const wire = (attr, fn, label) =>
      screenEl.querySelectorAll(`[${attr}]`).forEach((b) => b.onclick = async () => {
        const ok = window.TG ? await window.TG.confirmAsync(`Delete this ${label}?`) : confirm(`Delete this ${label}?`);
        if (!ok) return;
        try { await fn(b.getAttribute(attr)); toast("Deleted"); route(); }
        catch (e) { toast(e.message || "Couldn't delete"); }
      });
    wire("data-del-txn", window.API.deleteTransaction, "transaction");
    wire("data-del-acc", window.API.deleteAccount, "account");
    wire("data-del-bill", window.API.deleteBill, "bill");
    wire("data-del-debt", window.API.deleteDebt, "debt");
    wire("data-del-transfer", window.API.deleteTransfer, "transfer");
  }

  // ========================================================
  // INIT
  // ========================================================
  async function init(user) {
    state.user = user;
    window.API.setUser(user.id);
    try {
      const profile = await window.API.getProfile();
      state.currency = (profile && profile.base_currency) || window.APP_CONFIG.DEFAULT_CURRENCY || "USD";
    } catch (e) { /* profile may not exist yet */ }

    if (!location.hash) location.hash = "#/dashboard";
    window.onhashchange = route;
    route();
  }

  return { init };
})();
