// ============================================================
// MyMoney — authentication (Supabase Auth, email + password)
// ============================================================

(function () {
  const $ = (id) => document.getElementById(id);
  const authSection = $("auth");
  const appSection = $("app");

  let mode = "signin"; // signin | signup

  function showAuth() {
    appSection.classList.add("hidden");
    authSection.classList.remove("hidden");
  }
  function showApp(user) {
    authSection.classList.add("hidden");
    appSection.classList.remove("hidden");
    if (window.App) window.App.init(user);
  }

  function setMode(next) {
    mode = next;
    const signup = mode === "signup";
    $("authTitle").textContent = signup ? "Create your account" : "Welcome back";
    $("authSub").textContent = signup
      ? "Start tracking your money in a minute."
      : "Sign in to your personal finance control.";
    $("authSubmit").textContent = signup ? "Create account" : "Sign in";
    $("nameField").style.display = signup ? "flex" : "none";
    $("switchText").textContent = signup ? "Already have an account?" : "New here?";
    $("switchLink").textContent = signup ? "Sign in" : "Create account";
    $("password").autocomplete = signup ? "new-password" : "current-password";
    $("authError").textContent = "";
  }

  function notConfigured() {
    $("authTitle").textContent = "Almost there";
    $("authSub").textContent =
      "Add your Supabase URL and anon key in js/config.js, then reload. See README.md.";
    $("authForm").style.display = "none";
    $("switchLink").parentElement.style.display = "none";
  }

  document.addEventListener("DOMContentLoaded", () => {
    authSection.classList.remove("hidden");

    if (!window.SB_CONFIGURED) {
      notConfigured();
      return;
    }

    setMode("signin");

    $("switchLink").addEventListener("click", (e) => {
      e.preventDefault();
      setMode(mode === "signin" ? "signup" : "signin");
    });

    $("authForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = $("email").value.trim();
      const password = $("password").value;
      const name = $("name").value.trim();
      const btn = $("authSubmit");
      $("authError").textContent = "";
      btn.disabled = true;
      const original = btn.textContent;
      btn.textContent = "Please wait…";

      try {
        if (mode === "signup") {
          const { error } = await window.SB.auth.signUp({
            email,
            password,
            options: { data: { name } }
          });
          if (error) throw error;
          // If email confirmation is OFF, a session is returned and
          // onAuthStateChange swaps the view. If it's ON, tell the user.
          const { data } = await window.SB.auth.getSession();
          if (!data.session) {
            $("authError").style.color = "var(--green)";
            $("authError").textContent =
              "Check your email to confirm, then sign in.";
            setMode("signin");
          }
        } else {
          const { error } = await window.SB.auth.signInWithPassword({ email, password });
          if (error) throw error;
        }
      } catch (err) {
        $("authError").style.color = "var(--red)";
        $("authError").textContent = err.message || "Something went wrong.";
      } finally {
        btn.disabled = false;
        btn.textContent = original;
      }
    });

    // React to session changes (sign in, sign out, token refresh).
    window.SB.auth.onAuthStateChange((_event, session) => {
      if (session && session.user) showApp(session.user);
      else showAuth();
    });

    // Initial check.
    window.SB.auth.getSession().then(({ data }) => {
      if (data.session && data.session.user) showApp(data.session.user);
      else showAuth();
    });
  });

  // Exposed for the "More" screen.
  window.Auth = {
    signOut: () => window.SB && window.SB.auth.signOut()
  };
})();
