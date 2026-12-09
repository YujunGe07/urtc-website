/* Stanford URTC (styled site): the phone and tablet menu, click-to-copy, and a scroll fallback.
   [data-copy] (the homepage title) copies its value when clicked and shows a small "Copied" tag where it was clicked.
   The menu button (.nav-toggle) opens the header's links as a dropdown; a link, a tap elsewhere or Escape closes it.
   In browsers without CSS scroll timelines (Safari before 26) it hands the scroll position to the CSS as --sy, so the
   heroes still move and the top bar still turns solid (the ".sy" rules in style.css). */
(function () {
  "use strict";
  // Phones: the menu button opens the links as a dropdown; a link, a tap elsewhere or Escape closes it
  var head = document.querySelector("body > header"), toggle = head && head.querySelector(".nav-toggle");
  if (toggle) {
    head.classList.add("has-toggle");
    var setOpen = function (open) { head.classList.toggle("is-open", open); toggle.setAttribute("aria-expanded", open ? "true" : "false"); };
    toggle.addEventListener("click", function () { setOpen(!head.classList.contains("is-open")); });
    head.addEventListener("click", function (e) { if (e.target.closest("nav a")) setOpen(false); });
    document.addEventListener("click", function (e) { if (!head.contains(e.target)) setOpen(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && head.classList.contains("is-open")) { setOpen(false); toggle.focus(); } });
  }

  // Without CSS scroll timelines (Safari before 26), pass how far the page has scrolled, in screen heights x 100, as --sy;
  // the ".sy" rules in style.css move the heroes and fade the top bar with it, as the scroll timelines do elsewhere
  if (window.CSS && CSS.supports && !CSS.supports("animation-timeline: scroll()") && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var root = document.documentElement, ticking = false;
    var sy = function () { ticking = false; root.style.setProperty("--sy", (window.scrollY / window.innerHeight * 100).toFixed(2)); };
    root.classList.add("sy");
    addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(sy); } }, { passive: true });
    addEventListener("resize", sy);
    sy();
  }

  // Click to copy: the homepage title copies the conference's name, and a small tag says so where it was clicked
  document.querySelectorAll("[data-copy]").forEach(function (el) {
    el.addEventListener("click", function (e) {
      var text = el.getAttribute("data-copy");
      var said = function () {
        var tag = document.createElement("span");
        tag.className = "copied-tag";
        tag.setAttribute("role", "status");
        tag.innerHTML = "Copied <b></b>";
        tag.querySelector("b").textContent = text;
        tag.style.left = Math.max(110, Math.min(innerWidth - 110, e.clientX)) + "px";
        tag.style.top = Math.max(60, e.clientY) + "px";
        document.body.appendChild(tag);
        el.classList.add("is-copied");
        setTimeout(function () { tag.remove(); el.classList.remove("is-copied"); }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(said, function () {});
      else {   // older browsers: copy through a hidden field
        var f = document.createElement("textarea"); f.value = text; f.setAttribute("readonly", ""); f.style.cssText = "position:fixed;opacity:0";
        document.body.appendChild(f); f.select();
        try { if (document.execCommand("copy")) said(); } catch (err) {}
        f.remove();
      }
    });
  });
})();
