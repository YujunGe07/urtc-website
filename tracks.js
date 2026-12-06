/* Stanford URTC: horizontal strips (the homepage Tracks, the Call for Research key dates).
   A [data-hscroll] section pins to the screen and scrolling down slides its strip sideways: first the intro, then one
   panel after another. A sideways swipe or trackpad scroll counts the same as scrolling down (and back as up).
   The hand-off between directions is eased both ways: the strip holds for a moment after the section pins, starts
   slowly, slows to a stop at the last track and holds again before the page scrolls on.
   Links straight to a panel (index.html#track-d, from the call for research) land on it.
   Phones, "reduce motion" and no JS keep the plain grid.
   Every panel also gets --f, how much in focus it is: 1 for the one nearest the middle of the screen (across the strip,
   or down the page when it's the plain grid), easing to 0 nearly two panels' widths (or three quarters of a screen) away. The CSS decides what
   focus looks like (the homepage Tracks use it).
   A [data-fill] heading in the strip gets --fill, 0 to 1 over a further stretch of scrolling once the strip has stopped
   (the Tracks' closing call to submit fills with the event gradient), before the last hold lets the page go. */
(function () {
  "use strict";
  if (!window.matchMedia) return;
  document.querySelectorAll("[data-hscroll]").forEach(pinStrip);
  function pinStrip(sec) {
    var pin = sec.querySelector(".tracks-pin"), strip = sec.querySelector(".tracks-strip");
    var wide = matchMedia("(min-width: 721px)"), calm = matchMedia("(prefers-reduced-motion: reduce)");
    var on = false, travel = 0, hold = 0, run = 0, ticking = false;
    var items = Array.prototype.slice.call(sec.querySelectorAll(".tracks > li"));
    var fillEl = sec.querySelector("[data-fill]"), fill = 0;
    var FILL = 0.9;     // scrolling (in screens) that fills a [data-fill] heading with its gradient once the strip has stopped
    var LAST = 0.5;     // and the hold after it, so the call to submit doesn't slip away
    var HOLD = 0.16;    // scrolling (as a share of the screen's height) with the strip held still, as it pins and before it lets go
    var STRETCH = 1.3;  // scrolling per pixel of strip, so the eased middle doesn't rush
    function ease(u) { return u * u * (3 - 2 * u); }   // ease in and out

    function setup() {
      on = wide.matches && !calm.matches;
      sec.classList.toggle("is-h", on);
      refocus();
      sec.style.height = "";
      strip.style.transform = "";
      if (fillEl) fillEl.style.removeProperty("--fill");   // the plain grid shows it filled (the CSS default)
      if (!on) return;
      strip.style.setProperty("--pin-w", pin.clientWidth + "px");   // for a last panel that fills the screen (the Tracks' call to submit)
      travel = Math.max(0, strip.scrollWidth - pin.clientWidth);
      hold = HOLD * window.innerHeight;
      run = travel * STRETCH;
      fill = fillEl ? FILL * window.innerHeight : 0;
      var last = fillEl ? LAST * window.innerHeight : hold;
      sec.style.height = window.innerHeight + hold + run + fill + last + "px";   // a hold, the eased slide, the fill, another hold
      update();
    }
    function update() {
      if (!on) return;
      var y = -sec.getBoundingClientRect().top;
      var u = Math.min(1, Math.max(0, (y - hold) / (run || 1)));
      strip.style.transform = "translate3d(" + (-ease(u) * travel).toFixed(1) + "px,0,0)";
      if (fillEl) fillEl.style.setProperty("--fill", ease(Math.min(1, Math.max(0, (y - hold - run) / fill))).toFixed(3));   // slow to catch, quick, then settling
    }
    function pinned() {
      var r = sec.getBoundingClientRect();
      return on && r.top <= 1 && r.bottom >= window.innerHeight - 1;
    }
    function by(dy) { window.scrollBy({ top: dy, behavior: "instant" }); }

    // While pinned, sideways is down: a trackpad swipe or a touch swipe moves through the strip
    addEventListener("wheel", function (e) {
      if (!pinned() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();   // also keeps the browser's swipe-to-go-back from firing here
      by(e.deltaX * (e.deltaMode === 1 ? 16 : 1));
    }, { passive: false });
    var tx = null, ty = 0;
    pin.addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
    pin.addEventListener("touchmove", function (e) {
      if (tx === null || !on) return;
      var x = e.touches[0].clientX, y = e.touches[0].clientY;
      if (Math.abs(x - tx) > Math.abs(y - ty)) by(tx - x);
      tx = x; ty = y;
    }, { passive: true });
    pin.addEventListener("touchend", function () { tx = null; });

    // Opened at (or jumping to) #track-x: scroll to where that track's panel sits in the middle of the screen
    function toHash() {
      var t = location.hash && document.getElementById(location.hash.slice(1));
      if (!t || !strip.contains(t)) return;
      if (!on) return;
      var x = t.getBoundingClientRect().left - strip.getBoundingClientRect().left - (pin.clientWidth - t.offsetWidth) / 2;
      var want = Math.max(0, Math.min(1, x / (travel || 1))), lo = 0, hi = 1;
      for (var i = 0; i < 30; i++) { var mid = (lo + hi) / 2; if (ease(mid) < want) lo = mid; else hi = mid; }   // undo the easing
      window.scrollTo({ top: sec.getBoundingClientRect().top + window.scrollY + hold + lo * run, behavior: "instant" });
    }

    function focus() {
      ticking = false;
      var vw = window.innerWidth, vh = window.innerHeight;
      var f = items.map(function (li) {   // read every box first, then write, so the page lays out once
        var r = li.getBoundingClientRect();
        var d = on ? Math.abs(r.left + r.width / 2 - vw / 2) / (r.width * 1.8) : Math.abs(r.top + r.height / 2 - vh / 2) / (vh * 0.75);   // neighbours of the one in the middle sit about a third of the way in
        return ease(Math.max(0, 1 - d));
      });
      items.forEach(function (li, i) { li.style.setProperty("--f", f[i].toFixed(3)); });
    }
    function refocus() { if (!ticking) { ticking = true; requestAnimationFrame(focus); } }

    addEventListener("scroll", function () { update(); refocus(); }, { passive: true });
    addEventListener("resize", function () { setup(); refocus(); });
    if (wide.addEventListener) { wide.addEventListener("change", setup); calm.addEventListener("change", setup); }
    addEventListener("hashchange", toHash);
    addEventListener("load", function () { setup(); toHash(); refocus(); });
    setup();
    refocus();
  }
})();
