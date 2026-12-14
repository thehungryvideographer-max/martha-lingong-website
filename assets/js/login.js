/* Login page behaviour */
(function () {
  "use strict";
  const form = document.getElementById("login-form");
  const password = document.getElementById("password");
  const show = document.getElementById("show-password");
  const status = document.getElementById("login-status");
  const submit = form.querySelector('button[type="submit"]');

  show.addEventListener("click", () => {
    const visible = password.type === "text";
    password.type = visible ? "password" : "text";
    show.textContent = visible ? "Show" : "Hide";
    show.setAttribute("aria-pressed", String(!visible));
    password.focus();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "";
    if (!password.value.trim()) { status.textContent = "Enter your password."; return; }
    submit.disabled = true;
    try {
      const response = await fetch("/api/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: password.value })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.ok) { window.location.href = "/admin"; return; }
      status.textContent = data.error || "Could not log in.";
    } catch {
      status.textContent = "Cannot reach the site server. Is it running?";
    } finally {
      submit.disabled = false;
    }
  });
})();
