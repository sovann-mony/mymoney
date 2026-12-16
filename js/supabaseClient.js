// ============================================================
// MyMoney — Supabase client
// ============================================================

(function () {
  const cfg = window.APP_CONFIG || {};
  const configured =
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.includes("YOUR-PROJECT") &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR-ANON");

  if (!configured) {
    window.SB = null;
    window.SB_CONFIGURED = false;
    console.warn("[MyMoney] Supabase is not configured yet. Edit js/config.js.");
    return;
  }

  window.SB = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  window.SB_CONFIGURED = true;
})();
