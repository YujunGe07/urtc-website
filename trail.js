/* Stanford URTC: as the mouse moves across the call to submit, photos of breakthroughs made at Stanford appear under it
   along its path (after the Stanford Marriage Pact site), each a little tilted, and fade away after a moment.
   The photos wait, hidden, in .cta-stream (credits are in the footer); each one shown is a copy. They sit behind
   the heading and the button. Clicking the newest one shows what it is for a few seconds (its data-title).
   Mouse only; with "reduce motion" on, nothing appears. */
(function () {
  "use strict";
  var host = document.getElementById("submit-cta");
  if (!host || !window.matchMedia || !matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var figs = Array.prototype.slice.call(host.querySelectorAll(".cta-stream figure"));
  if (!figs.length) return;
  var STEP = 220;     // how far the mouse moves (px) between photos
  var MOST = 7;       // photos on screen at once
  var LIFE = 1400;    // how long each one stays (ms) before fading
  var TILT = 9;       // each photo lands at a fresh tilt up to this many degrees either way
  var SAY = 3000;     // how long a clicked photo's label stays (ms)
  var layer = document.createElement("div");
  layer.className = "cta-trail";
  layer.setAttribute("aria-hidden", "true");
  host.insertBefore(layer, host.firstChild);

  // fetch the photos as the call to submit comes near, so the first ones don't appear empty
  var load = function () { figs.forEach(function (f) { var im = f.querySelector("img"); if (im) im.loading = "eager"; }); };
  if (window.IntersectionObserver) {
    var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { load(); io.disconnect(); } }, { rootMargin: "0px 100% 0px 100%" });
    io.observe(host);
  } else load();

  var last = null, n = 0, live = [];
  function gone(card) {
    if (card.classList.contains("is-gone") || card.dataset.held) return;   // a labelled photo waits for its label
    card.classList.add("is-gone");
    setTimeout(function () { card.remove(); }, 500);
  }
  host.addEventListener("pointermove", function (e) {
    if (e.pointerType && e.pointerType !== "mouse") return;
    var r = host.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (last && Math.abs(x - last[0]) + Math.abs(y - last[1]) < STEP) return;
    last = [x, y];
    var card = figs[n % figs.length].cloneNode(true);
    card.className = "trail-card";
    card.removeAttribute("style");
    card.style.left = x + "px";
    card.style.top = y + "px";
    card.style.setProperty("--r", ((Math.random() * 2 - 1) * TILT).toFixed(1) + "deg");
    var im = card.querySelector("img");
    if (im) im.loading = "eager";
    n++;
    layer.appendChild(card);
    live.push(card);
    if (live.length > MOST) gone(live.shift());
    setTimeout(function () { gone(card); var i = live.indexOf(card); if (i >= 0) live.splice(i, 1); }, LIFE);
  });
  host.addEventListener("pointerleave", function () { last = null; });

  // a click on the newest photo (not on the button) says what it is, just under it
  host.addEventListener("click", function (e) {
    if (e.target.closest("a, button")) return;
    var card = live[live.length - 1];
    if (!card || card.classList.contains("is-gone") || card.dataset.held) return;
    var b = card.getBoundingClientRect(), r = host.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) return;
    var tag = document.createElement("p");
    tag.className = "trail-label";
    tag.textContent = card.getAttribute("data-title") || "";
    tag.style.top = b.bottom - r.top + 10 + "px";
    layer.appendChild(tag);
    var half = tag.offsetWidth / 2, x = b.left + b.width / 2 - r.left;
    tag.style.left = Math.max(half + 12, Math.min(r.width - half - 12, x)) + "px";   // kept on screen
    card.dataset.held = "1";
    setTimeout(function () {
      tag.classList.add("is-gone");
      setTimeout(function () { tag.remove(); }, 450);
      delete card.dataset.held;
      gone(card);
      var i = live.indexOf(card); if (i >= 0) live.splice(i, 1);
    }, SAY);
  });
})();
