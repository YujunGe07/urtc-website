/* Stanford URTC (styled site): the opening, once per visit, and the page transitions' starting points.
   Loaded in <head> (not deferred), so it can cover the page before it first paints and hear the transition events.

   The opening: one star of the logo appears in the middle of a dark screen and splits like a cell, first into two side by
   side, then one rising up and left, the other dropping down and right as it turns, until the two lock together as the logo.
   The logo zooms toward you while the dark screen tears apart along the line between its stars, revealing the page.
   The two stars run together like liquid while they split (an SVG "goo" filter: blur, then a hard alpha threshold).
   Click, tap or any key skips to the reveal. It plays once per visit (sessionStorage), never with "reduce motion" on,
   and not when the address has ?nointro.
   images/logo-star-a.png is the logo's top-left star in the logo's own box; the other star is the same shape turned
   half a turn, so both are drawn from it.

   The page transitions (style.css, "page transitions"): leaving, this page notes where its planet is on screen, so the
   next page can start it shrinking into that point while the new page opens out of its own planet. */
(function () {
  "use strict";
  var root = document.documentElement, KEY = "urtc-intro";
  function get(k) { try { return sessionStorage.getItem(k); } catch (e) { return "1"; } }
  function put(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- page transitions ----------
  function planetOnScreen() {   // this page's planet (style.css: --pl-x, --pl-y), where it is on screen now
    var probe = document.createElement("i");
    probe.style.cssText = "position:absolute;left:var(--pl-x);top:var(--pl-y);width:0;height:0;pointer-events:none";
    document.body.appendChild(probe);
    var r = probe.getBoundingClientRect(), y = r.top;
    probe.remove();
    if (document.querySelector("main > .hero")) y += Math.min(window.scrollY, innerHeight * 0.6);   // the homepage hero holds still while it's pinned
    if (y < -innerHeight * 0.25 || y > innerHeight * 1.1) return { x: innerWidth / 2, y: 0 };   // scrolled well past it: shrink to the top
    return { x: r.left, y: y };
  }
  addEventListener("pageswap", function (e) {
    if (!e.viewTransition) return;
    put(KEY, "1");
    put("urtc-vt", JSON.stringify(planetOnScreen()));
  });
  addEventListener("pagereveal", function (e) {
    if (!e.viewTransition) return;
    var o = null;
    try { o = JSON.parse(get("urtc-vt") || "null"); } catch (err) {}
    if (o) { root.style.setProperty("--vt-ox", o.x + "px"); root.style.setProperty("--vt-oy", o.y + "px"); }
  });

  // ---------- the opening ----------
  if (reduce || get(KEY) === "1" || /nointro/.test(location.search) || !window.requestAnimationFrame) return;   // ?nointro: straight to the page (for testing)
  root.classList.add("intro-on", "intro-play");   // style.css covers the page at once, and holds the scroll
  var safety = setTimeout(finish, 7000);

  var CA = [0.3206, 0.3676];   // the star's centre in the logo's box; the other star's is at 1 - CA (it's the same shape turned half a turn)
  var el, s1, s2, blur, matrix, panes, W, H, C, L, V, U, t0 = 0, skipped = false, ended = false;
  var T_LOGO = 2350, T_END = 3250;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function inout(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
  function back(p) { var c = 1.7; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }

  function build() {
    W = innerWidth; H = innerHeight; L = Math.min(W, H) * 0.4; C = [W / 2, H / 2];
    var ab = [(1 - 2 * CA[0]), (1 - 2 * CA[1])], n = Math.sqrt(ab[0] * ab[0] + ab[1] * ab[1]);
    V = [ab[0] / n, ab[1] / n]; U = [-V[1], V[0]];   // V: from the top-left star to the other; U: the line between them
    var M = (W + H) * 2, pt = function (a, b) { return (C[0] + U[0] * a + V[0] * b).toFixed(1) + "px " + (C[1] + U[1] * a + V[1] * b).toFixed(1) + "px"; };
    var clipA = "polygon(" + [pt(-M, 0), pt(M, 0), pt(M, -M), pt(-M, -M)].join(",") + ")", clipB = "polygon(" + [pt(-M, 0), pt(M, 0), pt(M, M), pt(-M, M)].join(",") + ")";
    var star = '<image href="images/logo-star-a.png" width="' + L + '" height="' + L + '"/>';
    el = document.createElement("div");
    el.className = "intro";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<div class="intro-pane" style="clip-path:' + clipA + '"></div><div class="intro-pane" style="clip-path:' + clipB + '"></div>' +
      '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '"><defs>' +
      '<filter id="intro-goo" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0"/>' +
      '<feColorMatrix type="matrix" values="0 0 0 0 .961  0 0 0 0 .929  0 0 0 0 .886  0 0 0 1 0"/></filter></defs>' +
      '<g filter="url(#intro-goo)">' + star + star + "</g></svg>";
    document.body.appendChild(el);
    panes = el.querySelectorAll(".intro-pane");
    var imgs = el.querySelectorAll("image");
    s1 = imgs[0]; s2 = imgs[1];
    blur = el.querySelector("feGaussianBlur"); matrix = el.querySelector("feColorMatrix");
    root.classList.remove("intro-on");   // the overlay covers the page from here
    el.addEventListener("pointerdown", skip);
    addEventListener("keydown", skip);
    draw(0);
    requestAnimationFrame(frame);
  }
  function skip() { skipped = true; }
  function place(img, x, y, rot, k) {   // the star's centre at (x, y), turned rot degrees, scaled k
    img.setAttribute("transform", "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ") rotate(" + rot.toFixed(2) + ") scale(" + k.toFixed(4) + ") translate(" + (-CA[0] * L).toFixed(2) + " " + (-CA[1] * L).toFixed(2) + ")");
  }
  function goo(g) {   // 1: stars run together like liquid; 0: crisp
    blur.setAttribute("stdDeviation", (0.03 * L * g).toFixed(2));
    matrix.setAttribute("values", "0 0 0 0 .961  0 0 0 0 .929  0 0 0 0 .886  0 0 0 " + (1 + 17 * g).toFixed(2) + " " + (-7 * g).toFixed(2));
  }
  function draw(t) {
    var a = [-0.1794 * L, -0.1324 * L], b = [0.1773 * L, 0.1302 * L], d1 = 0.32 * L;   // the stars' places in the logo, relative to its centre
    var p1 = back(seg(t, 0, 520)), p2 = inout(seg(t, 620, 1320)), p3 = inout(seg(t, 1420, 2170)), p5 = inout(seg(t, T_LOGO, T_END));
    var k = (t < 620 ? p1 : 1) * (1 - 0.08 * p2 + 0.08 * p3);
    var x1 = -d1 * p2 + (a[0] + d1) * p3, y1 = a[1] * p3, x2 = d1 * p2 + (b[0] - d1) * p3, y2 = b[1] * p3;
    var r1 = -22 * (1 - p1), r2 = r1 + 180 * p3;   // side by side first, then the second star turns half a turn as it drops into place
    goo(t < 1900 ? 1 : 1 - seg(t, 1900, 2250));
    // the reveal: everything zooms from the middle while the two halves of the dark pull apart along V
    var z = 1 + 2.4 * p5 * p5, sep = p5 * 0.8 * Math.sqrt(W * W + H * H);
    place(s1, C[0] + z * x1 - V[0] * sep, C[1] + z * y1 - V[1] * sep, r1, k * z);
    place(s2, C[0] + z * x2 + V[0] * sep, C[1] + z * y2 + V[1] * sep, r2, k * z);
    var tr = function (sgn) { return "translate(" + (sgn * V[0] * sep).toFixed(1) + "px, " + (sgn * V[1] * sep).toFixed(1) + "px) scale(" + z.toFixed(3) + ")"; };
    panes[0].style.transform = tr(-1); panes[1].style.transform = tr(1);
    el.style.opacity = p5 > 0.8 ? (1 - (p5 - 0.8) / 0.2).toFixed(3) : "1";
  }
  function frame(now) {
    if (ended) return;
    if (!t0) t0 = now;
    var t = now - t0;
    if (skipped && t < T_LOGO) { t0 = now - T_LOGO; t = T_LOGO; skipped = false; }   // straight to the reveal
    draw(Math.min(t, T_END));
    if (t >= T_END) finish(); else requestAnimationFrame(frame);
  }
  function finish() {
    if (ended) return;
    ended = true; clearTimeout(safety);
    if (el) el.remove();
    root.classList.remove("intro-on", "intro-play");
    removeEventListener("keydown", skip);
    put(KEY, "1");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();
