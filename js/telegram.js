// ============================================================
// MyMoney — Telegram Mini App integration
// Works as a no-op in a normal browser.
// ============================================================

window.TG = (function () {
  const tg = window.Telegram && window.Telegram.WebApp;
  const inTelegram = !!(tg && tg.initData);

  if (inTelegram) {
    tg.ready();
    tg.expand(); // use the full screen height
    try {
      tg.setHeaderColor("#F6F7FB");
      tg.setBackgroundColor("#F6F7FB");
    } catch (e) { /* older Telegram clients */ }
    document.documentElement.classList.add("in-telegram");

    // Telegram's own Back button: go back one screen, or to the dashboard.
    tg.BackButton.onClick(() => {
      if (history.length > 1) history.back();
      else location.hash = "#/dashboard";
    });
  }

  // Show Telegram's Back button everywhere except the dashboard / login.
  function syncBackButton(routeKey) {
    if (!inTelegram) return;
    if (routeKey && routeKey !== "dashboard") tg.BackButton.show();
    else tg.BackButton.hide();
  }

  // Native confirm inside Telegram (browser confirm() is unreliable there).
  function confirmAsync(message) {
    if (inTelegram) return new Promise((resolve) => tg.showConfirm(message, (ok) => resolve(!!ok)));
    return Promise.resolve(window.confirm(message));
  }

  // Open a URL in the phone's normal browser (used for CSV export).
  function openExternal(url) {
    if (inTelegram) tg.openLink(url);
    else window.open(url, "_blank");
  }

  return { inTelegram, tg, syncBackButton, confirmAsync, openExternal };
})();
