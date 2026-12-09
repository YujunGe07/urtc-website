/* Stanford URTC: horizontal strips (the homepage At a glance and Tracks, the Call for Research key dates).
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
    var FILL = 1.6;     // scrolling (in screens) that fills a [data-fill] heading with its gradient once the strip has stopped
    var LAST = 0.5;     // and the hold after it, so the call to submit doesn't slip away
    var EASE_IN = 1500; // at the end of the fill, scrolling down is slowed right down and eases back to full speed over this long (ms),
    var QUIET = 450;    // or at once after a pause this long: a flurry of scrolling can't fling past the call to submit
    var gate = 0, passed = false, since = 0, last = 0;
    var HOLD = 0.16;    // scrolling (as a share of the screen's height) with the strip held still, as it pins and before it lets go
    var STRETCH = parseFloat(sec.getAttribute("data-hscroll")) || 1.3;  // scrolling per pixel of strip, so the eased middle doesn't rush (lower for a quicker strip: At a glance uses .65)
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
      if (fillEl) passed = window.scrollY > where() + 2;   // already below it (a reload further down): no resistance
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

    // The catch at the call to submit: arriving where its heading has filled, scrolling down meets resistance that eases off
    // (no snapping back). Past the section, or after a pause, it's normal again; going back above sets it again.
    function where() { return gate = sec.getBoundingClientRect().top + window.scrollY + hold + run + fill; }   // measured live: the page above can still shift
    function guard() { if (on && fillEl && window.scrollY < where() - 2) { passed = false; since = 0; } }
    if (fillEl) addEventListener("wheel", function (e) {
      if (!on || passed || e.deltaY <= 0) return;
      var y = window.scrollY, now = performance.now(), dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      if (y < where() - 1) {   // above it: a tick that would carry past it stops right on it
        if (y + dy > gate) { e.preventDefault(); by(gate - y); since = now; last = now; }
        return;
      }
      if (since && now - last > QUIET) { passed = true; return; }   // they paused: carry on
      if (!since) since = now;
      last = now;
      var k = Math.min(1, (now - since) / EASE_IN);
      if (k >= 1) { passed = true; return; }
      e.preventDefault();
      by(dy * (0.03 + 0.97 * k * k));   // from a crawl back up to full speed
    }, { passive: false });

    addEventListener("scroll", function () { guard(); update(); refocus(); }, { passive: true });
    addEventListener("resize", function () { setup(); refocus(); });
    if (wide.addEventListener) { wide.addEventListener("change", setup); calm.addEventListener("change", setup); }
    addEventListener("hashchange", toHash);
    addEventListener("load", function () { setup(); toHash(); refocus(); });
    setup();
    refocus();
  }
})();
