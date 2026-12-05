/* Stanford URTC: the tracks as a horizontal strip (homepage).
   The Tracks section pins to the screen and scrolling down slides its strip sideways: first the intro, then one
   track after another. A sideways swipe or trackpad scroll counts the same as scrolling down (and back as up).
   Links straight to a track (index.html#track-d, from the call for research) land on its panel.
   Phones, "reduce motion" and no JS keep the plain grid. */
(function () {
  "use strict";
  var sec = document.getElementById("tracks");
  if (!sec || !window.matchMedia) return;
  var pin = sec.querySelector(".tracks-pin"), strip = sec.querySelector(".tracks-strip");
  var wide = matchMedia("(min-width: 721px)"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  var on = false, travel = 0;

  function setup() {
    on = wide.matches && !calm.matches;
    sec.classList.toggle("is-h", on);
    sec.style.height = "";
    strip.style.transform = "";
    if (!on) return;
    travel = Math.max(0, strip.scrollWidth - pin.clientWidth);
    sec.style.height = window.innerHeight + travel + "px";   // as much scrolling down as there is strip to slide
    update();
  }
  function update() {
    if (!on) return;
    var p = Math.min(1, Math.max(0, -sec.getBoundingClientRect().top / (travel || 1)));
    strip.style.transform = "translate3d(" + (-p * travel).toFixed(1) + "px,0,0)";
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
    if (!on || !t || !strip.contains(t)) return;
    var x = t.getBoundingClientRect().left - strip.getBoundingClientRect().left - (pin.clientWidth - t.offsetWidth) / 2;
    window.scrollTo({ top: sec.getBoundingClientRect().top + window.scrollY + Math.max(0, Math.min(travel, x)), behavior: "instant" });
  }

  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", setup);
  if (wide.addEventListener) { wide.addEventListener("change", setup); calm.addEventListener("change", setup); }
  addEventListener("hashchange", toHash);
  addEventListener("load", function () { setup(); toHash(); });
  setup();
})();
