// ============================================================
// MyMoney — authentication (Supabase Auth, email + password)
// ============================================================

(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.Prefs.t(k, v);
  const authSection = $("auth");
  const appSection = $("app");

  let mode = "signin"; // signin | signup
  let configured = true;

  const SUN = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';

  function showAuth() {
    appSection.classList.add("hidden");
    authSection.classList.remove("hidden");
    if (window.TG) window.TG.syncBackButton(null);
  }
  function showApp(user) {
    authSection.classList.add("hidden");
    appSection.classList.remove("hidden");
    if (window.App) window.App.init(user);
  }

  function setMsg(text, ok) {
    const el = $("authError");
    el.textContent = text || "";
    el.classList.toggle("ok", !!ok);
  }

  function renderTexts() {
    // language pills + theme icon
    document.querySelectorAll("[data-set-lang]").forEach((b) =>
      b.classList.toggle("on", b.dataset.setLang === window.Prefs.lang));
    $("authThemeBtn").innerHTML = window.Prefs.mode === "dark" ? SUN : MOON;

    if (!configured) {
      $("authTitle").textContent = t("auth.notConfigured");
      $("authSub").textContent = t("auth.notConfiguredSub");
      return;
    }
    const signup = mode === "signup";
    $("authTitle").textContent = t(signup ? "auth.create" : "auth.welcome");
    $("authSub").textContent = t(signup ? "auth.createSub" : "auth.welcomeSub");
    $("authSubmit").textContent = t(signup ? "auth.createBtn" : "auth.signIn");
    $("nameField").style.display = signup ? "flex" : "none";
    $("forgotLink").style.display = signup ? "none" : "block";
    $("switchText").textContent = t(signup ? "auth.haveAccount" : "auth.newHere");
    $("switchLink").textContent = t(signup ? "auth.signIn" : "auth.createBtn");
    $("password").autocomplete = signup ? "new-password" : "current-password";
  }

  function setMode(next) { mode = next; setMsg(""); renderTexts(); }

  document.addEventListener("DOMContentLoaded", () => {
    authSection.classList.remove("hidden");

    // Language + theme controls on the sign-in screen
    document.querySelectorAll("[data-set-lang]").forEach((b) =>
      b.addEventListener("click", () => window.Prefs.setLang(b.dataset.setLang)));
    $("authThemeBtn").addEventListener("click", () =>
      window.Prefs.setTheme(window.Prefs.mode === "dark" ? "light" : "dark"));
    window.Prefs.onChange(renderTexts);

    if (!window.SB_CONFIGURED) {
      configured = false;
      $("authForm").style.display = "none";
      $("forgotLink").style.display = "none";
      $("switchLink").parentElement.style.display = "none";
      renderTexts();
      return;
    }

    setMode("signin");

    $("switchLink").addEventListener("click", (e) => {
      e.preventDefault();
      setMode(mode === "signin" ? "signup" : "signin");
    });

    $("forgotLink").addEventListener("click", async (e) => {
      e.preventDefault();
      const email = $("email").value.trim();
      if (!email) { setMsg(t("auth.forgotNeedEmail")); $("email").focus(); return; }
      try {
        const redirectTo = location.origin + location.pathname;
        const { error } = await window.SB.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        setMsg(t("auth.forgotSent"), true);
      } catch (err) {
        setMsg(err.message || t("auth.error"));
      }
    });

    $("authForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = $("email").value.trim();
      const password = $("password").value;
      const name = $("name").value.trim();
      const btn = $("authSubmit");
      setMsg("");
      btn.disabled = true;
      btn.textContent = t("auth.wait");

      try {
        if (mode === "signup") {
          const { error } = await window.SB.auth.signUp({ email, password, options: { data: { name } } });
          if (error) throw error;
          const { data } = await window.SB.auth.getSession();
          if (!data.session) { setMode("signin"); setMsg(t("auth.confirmEmail"), true); }
        } else {
          const { error } = await window.SB.auth.signInWithPassword({ email, password });
          if (error) throw error;
        }
      } catch (err) {
        setMsg(err.message || t("auth.error"));
      } finally {
        btn.disabled = false;
        renderTexts();
      }
    });

    // Session changes (sign in, sign out, refresh, password-reset link)
    window.SB.auth.onAuthStateChange(async (event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        const pw = window.prompt(t("auth.newPassword"));
        if (pw && pw.length >= 6) {
          const { error } = await window.SB.auth.updateUser({ password: pw });
          window.alert(error ? (error.message || t("auth.error")) : t("auth.passwordUpdated"));
        }
      }
      if (session && session.user) showApp(session.user);
      else showAuth();
    });

    window.SB.auth.getSession().then(({ data }) => {
      if (data.session && data.session.user) showApp(data.session.user);
      else showAuth();
    });
  });

  window.Auth = {
    signOut: () => window.SB && window.SB.auth.signOut()
  };
})();
