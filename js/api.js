// ============================================================
// MyMoney — data access layer (Supabase)
// Every write includes user_id; Row Level Security enforces ownership.
// ============================================================

window.API = (function () {
  const sb = () => window.SB;
  let uid = null;

  function setUser(id) { uid = id; }
  function monthStart(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  }
  async function unwrap(p) {
    const { data, error } = await p;
    if (error) throw error;
    return data;
  }

  return {
    setUser,
    monthStart,
    get uid() { return uid; },

    // ---- profile ----
    getProfile: () =>
      unwrap(sb().from("profiles").select("*").eq("id", uid).single()),
    updateProfile: (patch) =>
      unwrap(sb().from("profiles").update(patch).eq("id", uid).select().single()),

    // ---- accounts ----
    listAccounts: () =>
      unwrap(sb().from("account_balances").select("*").order("created_at")),
    addAccount: (a) =>
      unwrap(sb().from("accounts").insert([{ ...a, user_id: uid }]).select().single()),
    updateAccount: (id, patch) =>
      unwrap(sb().from("accounts").update(patch).eq("id", id).select().single()),
    deleteAccount: (id) =>
      unwrap(sb().from("accounts").delete().eq("id", id)),

    // ---- categories ----
    listCategories: () =>
      unwrap(sb().from("categories").select("*").order("kind").order("name")),
    addCategory: (c) =>
      unwrap(sb().from("categories").insert([{ ...c, user_id: uid }]).select().single()),

    // ---- transactions ----
    listTransactions: ({ limit = 100, from = null, to = null } = {}) => {
      let q = sb()
        .from("transactions")
        .select("*, account:accounts(name,currency), category:categories(name,color,kind)")
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit);
      if (from) q = q.gte("occurred_on", from);
      if (to) q = q.lte("occurred_on", to);
      return unwrap(q);
    },
    addTransaction: (t) =>
      unwrap(sb().from("transactions").insert([{ ...t, user_id: uid }]).select().single()),
    updateTransaction: (id, patch) =>
      unwrap(sb().from("transactions").update(patch).eq("id", id).select().single()),
    deleteTransaction: (id) =>
      unwrap(sb().from("transactions").delete().eq("id", id)),

    // ---- budgets ----
    listBudgets: (period) =>
      unwrap(sb().from("budgets").select("*, category:categories(name,color)").eq("period", period)),
    upsertBudget: (category_id, period, amount) =>
      unwrap(
        sb()
          .from("budgets")
          .upsert([{ user_id: uid, category_id, period, amount }], {
            onConflict: "user_id,category_id,period"
          })
          .select()
          .single()
      ),

    // ---- goals ----
    listGoals: () =>
      unwrap(sb().from("goals").select("*").order("created_at")),
    addGoal: (g) =>
      unwrap(sb().from("goals").insert([{ ...g, user_id: uid }]).select().single()),
    updateGoal: (id, patch) =>
      unwrap(sb().from("goals").update(patch).eq("id", id).select().single()),
    deleteGoal: (id) =>
      unwrap(sb().from("goals").delete().eq("id", id)),

    // ---- bills ----
    listBills: () =>
      unwrap(sb().from("bills").select("*").eq("active", true).order("due_day")),
    addBill: (b) =>
      unwrap(sb().from("bills").insert([{ ...b, user_id: uid }]).select().single()),
    updateBill: (id, patch) =>
      unwrap(sb().from("bills").update(patch).eq("id", id).select().single()),
    deleteBill: (id) =>
      unwrap(sb().from("bills").delete().eq("id", id)),

    // ---- transfers ----
    listTransfers: (limit = 50) =>
      unwrap(
        sb()
          .from("transfers")
          .select("*, from:accounts!transfers_from_account_id_fkey(name,currency), to:accounts!transfers_to_account_id_fkey(name,currency)")
          .order("occurred_on", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(limit)
      ),
    addTransfer: (t) =>
      unwrap(sb().from("transfers").insert([{ ...t, user_id: uid }]).select().single()),
    deleteTransfer: (id) =>
      unwrap(sb().from("transfers").delete().eq("id", id)),

    // ---- debts ----
    listDebts: () =>
      unwrap(sb().from("debts").select("*").order("created_at")),
    addDebt: (d) =>
      unwrap(sb().from("debts").insert([{ ...d, user_id: uid }]).select().single()),
    updateDebt: (id, patch) =>
      unwrap(sb().from("debts").update(patch).eq("id", id).select().single()),
    deleteDebt: (id) =>
      unwrap(sb().from("debts").delete().eq("id", id)),

    // ---- Telegram alerts (server functions) ----
    sendTestAlert: () => unwrap(sb().rpc("send_test_alert")),
    sendMyReport: () => unwrap(sb().rpc("send_my_report"))
  };
})();
