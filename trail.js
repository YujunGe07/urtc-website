/* Stanford URTC: as the mouse moves across the call to submit, photos of breakthroughs made at Stanford appear under it
   along its path (after the Stanford Marriage Pact site), each a little tilted, and fade away after a moment.
   The photos (with their captions and credits) wait, hidden, in .cta-stream; each one shown is a copy. They sit behind
   the heading and the button. Mouse only; with "reduce motion" on, nothing appears. */
(function () {
  "use strict";
  var host = document.getElementById("submit-cta");
  if (!host || !window.matchMedia || !matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var figs = Array.prototype.slice.call(host.querySelectorAll(".cta-stream figure"));
  if (!figs.length) return;
  var STEP = 120;     // how far the mouse moves (px) between photos
  var MOST = 7;       // photos on screen at once
  var LIFE = 1400;    // how long each one stays (ms) before fading
  var TILT = [-7, 5, -3, 8, -5, 4, -8, 6];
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
    if (card.classList.contains("is-gone")) return;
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
    card.style.setProperty("--r", TILT[n % TILT.length] + "deg");
    var im = card.querySelector("img");
    if (im) im.loading = "eager";
    n++;
    layer.appendChild(card);
    live.push(card);
    if (live.length > MOST) gone(live.shift());
    setTimeout(function () { gone(card); var i = live.indexOf(card); if (i >= 0) live.splice(i, 1); }, LIFE);
  });
  host.addEventListener("pointerleave", function () { last = null; });
})();
