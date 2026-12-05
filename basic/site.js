/* Stanford URTC (basic version): fills links and text from config.js
   and sets the footer year. */
(function () {
  "use strict";

  var cfg = window.URTC_CONFIG || {};

  // <a data-config-href="contactEmail" href="fallback.html">
  // <span data-config-text="contactEmail">Coming soon</span>
  function configValue(key) {
    return String(cfg[key] || "").trim();
  }

  document.querySelectorAll("[data-config-href]").forEach(function (el) {
    var key = el.getAttribute("data-config-href");
    var value = configValue(key);
    if (!value) {
      el.classList.add("is-pending");
      if (el.hasAttribute("data-pending-disable")) {
        el.removeAttribute("href");
        el.setAttribute("aria-disabled", "true");
        el.setAttribute("role", "link");
      }
      return;
    }
    var isEmail = /Email$/.test(key);
    el.href = isEmail ? "mailto:" + value : value;
    if (!isEmail && /^https?:/i.test(value)) {
      el.target = "_blank";
      el.rel = "noopener";
    }
    var label = el.getAttribute("data-ready-label");
    var labelTarget = el.querySelector("[data-label]");
    if (label && labelTarget) labelTarget.textContent = label;
  });

  document.querySelectorAll("[data-config-text]").forEach(function (el) {
    var value = configValue(el.getAttribute("data-config-text"));
    if (value) el.textContent = value;
  });

  document.querySelectorAll("[data-year]").forEach(function (n) {
    n.textContent = new Date().getFullYear();
  });
})();
