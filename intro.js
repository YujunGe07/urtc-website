/* Stanford URTC (styled site): the opening, once per visit.
   Loaded in <head> (not deferred), so it can cover the page before it first paints.

   A single plain star appears in the middle of a dark screen and flows into the shape of the logo's top-left star.
   It splits like a cell, first into two side by side (a liquid neck between them thins and snaps), then one rising up
   and left and the other dropping down and right, until the two lock together as the logo: one curved path, out to
   the sides and round into place, so it never slows between the two. Then the hollow S between the stars becomes
   a window onto the page and the view pushes into it, the dark pushed out past the edges, and the stars slide apart.
   Every edge is hard: the window's edges sit just inside the stars, so only its two short ends at the logo's outer
   corners ever show (curved in like the stars' sides), and those leave the screen first. The steps run in order, each handing on to the next
   without stopping, with a slow drift toward you underneath. About 1.7 seconds in all.
   The shapes run together like liquid while they change (an SVG "goo" filter: blur, then a hard alpha threshold).
   Click, tap or any key skips to the reveal. It plays once per visit (sessionStorage), never with "reduce motion" on,
   and not when the address has ?nointro.
   images/logo-star-a.png is the logo's top-left star in the logo's own box; the other star is the same shape turned
   half a turn, so both are drawn from it. */
(function () {
  "use strict";
  var root = document.documentElement, KEY = "urtc-intro";
  function seen() { try { return sessionStorage.getItem(KEY) === "1"; } catch (e) { return true; } }
  function remember() { try { sessionStorage.setItem(KEY, "1"); } catch (e) {} }
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || seen() || /nointro/.test(location.search) || !window.requestAnimationFrame) return;
  root.classList.add("intro-on", "intro-play");   // style.css covers the page at once, and holds the scroll
  var safety = setTimeout(finish, 5000);

  var CA = [0.3206, 0.3676];   // the star's centre in the logo's box; the other star's is at 1 - CA
  // the top-left star's side facing the S, a few px inside the star (traced from logo-star-a.png): from its upper-right
  // tip, round the S, along the underside of its lower arm to its bottom tip. The other star's side is the same points
  // turned half a turn about the box centre. Between the two (closed tip to tip at the logo's outer corners) is the
  // window the page shows through: the S and the two pockets at its ends.
  var EDGE = [[.6348, .1855], [.6348, .1934], [.6309, .1973], [.5762, .207], [.5449, .2148], [.4961, .2324], [.4648, .248],
    [.4336, .2676], [.4141, .2832], [.3789, .3203], [.3594, .3496], [.3457, .377], [.3457, .3809], [.3398, .3906],
    [.3398, .3945], [.334, .4082], [.332, .4258], [.3301, .4277], [.3301, .4375], [.3281, .4395], [.3281, .4629],
    [.3301, .4648], [.332, .4844], [.3438, .5117], [.3613, .5352], [.3867, .5547], [.4141, .5684], [.4473, .5801],
    [.4512, .584], [.4531, .5918], [.4492, .5977], [.2559, .5996], [.252, .6016], [.2461, .6133], [.2461, .6191],
    [.2422, .625], [.2324, .6563], [.2285, .6621], [.2246, .6777], [.2207, .6836], [.2207, .6895], [.2168, .6953],
    [.2129, .7109], [.2031, .7324], [.1992, .748], [.1953, .7539], [.1953, .7598], [.1895, .7676]];
  // each step starts while the one before is still easing out, so the motion never stops; the S opens once the stars
  // have all but locked (the window is cut for the finished logo)
  var T = { born: 240, flow: [130, 400], split: [290, 1000], crisp: [880, 1010],
    reveal: [910, 1700], hole: [1010, 1120], pull: [1320, 1700], fade: [1620, 1700] };
  var el, s1, s2, plain, bridge, blur, matrix, hole, W, H, C, L, V, ZM, t0 = 0, skipped = false, ended = false;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(t, r) { return clamp((t - r[0]) / (r[1] - r[0])); }
  function sine(p) { return (1 - Math.cos(Math.PI * p)) / 2; }   // eases in and out gently, so the overlapping steps hand on smoothly
  function out3(p) { return 1 - Math.pow(1 - p, 3); }
  // the split path (below) is a curve that swings out and back in, so taken at an even pace in its own parameter it
  // would slow at the turn; this table maps distance travelled (0 to 1) back to the parameter, so the pace stays even
  var ARC = (function () {
    var a = [-0.1794, -0.1324], qx = -0.64 - 0.5 * a[0], len = [0], px = 0, py = 0;
    for (var i = 1; i <= 64; i++) {
      var u = i / 64, x = 2 * u * (1 - u) * qx + u * u * a[0], y = u * u * a[1];
      len.push(len[i - 1] + Math.hypot(x - px, y - py)); px = x; py = y;
    }
    return len.map(function (v) { return v / len[64]; });
  })();
  // the two part quickly, slow (to about half pace) while the neck between them stretches and snaps, then speed on
  function tension(e) { var c = 0.54, A = 0.55; return e - A / (2 * Math.PI) * (Math.sin(2 * Math.PI * (e - c)) + Math.sin(2 * Math.PI * c)); }
  function along(e) {
    for (var i = 1; i < 64 && ARC[i] < e; i++);
    return (i - 1 + (e - ARC[i - 1]) / ((ARC[i] - ARC[i - 1]) || 1)) / 64;
  }

  function build() {
    W = innerWidth; H = innerHeight; L = Math.min(W, H) * 0.4; C = [W / 2, H / 2];
    ZM = 5 * Math.max(W, H) / L;   // how far the view pushes in: far enough that the S is wider than the screen
    var ab = [1 - 2 * CA[0], 1 - 2 * CA[1]], n = Math.sqrt(ab[0] * ab[0] + ab[1] * ab[1]);
    V = [ab[0] / n, ab[1] / n];   // from the top-left star toward the other
    var star = '<image href="images/logo-star-a.png" width="' + L + '" height="' + L + '" opacity="0"/>';
    var r = 0.27 * L, c = 0.045 * L;   // a plain four-point star, its sides curving in
    var plainPath = "M0," + (-r) + " C" + c + "," + (-c) + " " + c + "," + (-c) + " " + r + ",0 C" + c + "," + c + " " + c + "," + c + " 0," + r +
      " C" + (-c) + "," + c + " " + (-c) + "," + c + " " + (-r) + ",0 C" + (-c) + "," + (-c) + " " + (-c) + "," + (-c) + " 0," + (-r) + "Z";
    el = document.createElement("div");
    el.className = "intro";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '"><defs>' +
      '<radialGradient id="intro-bg" r=".6"><stop offset="0" stop-color="#0C0F17"/><stop offset="1" stop-color="#06080D"/></radialGradient>' +
      '<mask id="intro-hole" maskUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '"><rect width="' + W + '" height="' + H + '" fill="#fff"/><path fill="#000" fill-opacity="0"/></mask>' +
      '<filter id="intro-goo" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0"/>' +
      '<feColorMatrix type="matrix" values="0 0 0 0 .961  0 0 0 0 .929  0 0 0 0 .886  0 0 0 1 0"/></filter></defs>' +
      '<rect width="' + W + '" height="' + H + '" fill="url(#intro-bg)" mask="url(#intro-hole)"/>' +
      '<g filter="url(#intro-goo)"><path d="' + plainPath + '" fill="#000"/><ellipse fill="#000" rx="0" ry="0"/>' + star + star + "</g></svg>";
    document.body.appendChild(el);
    var imgs = el.querySelectorAll("image");
    s1 = imgs[0]; s2 = imgs[1]; plain = el.querySelector("g path"); bridge = el.querySelector("ellipse"); hole = el.querySelector("mask path");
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
  function goo(g) {   // 1: the shapes run together like liquid; 0: crisp
    blur.setAttribute("stdDeviation", (0.03 * L * g).toFixed(2));
    matrix.setAttribute("values", "0 0 0 0 .961  0 0 0 0 .929  0 0 0 0 .886  0 0 0 " + (1 + 17 * g).toFixed(2) + " " + (-7 * g).toFixed(2));
  }
  function draw(t) {
    var a = [-0.1794 * L, -0.1324 * L], b = [0.1773 * L, 0.1302 * L], d1 = 0.32 * L;   // the stars' places in the logo, relative to its centre
    var born = out3(clamp(t / T.born)), flow = sine(seg(t, T.flow)), sp = along(tension(sine(seg(t, T.split))));
    // the plain star: swells in, then gives way to the logo's star in the same place
    plain.setAttribute("transform", "translate(" + C[0].toFixed(2) + " " + C[1].toFixed(2) + ") rotate(" + (-30 * (1 - born) + 20 * flow).toFixed(2) + ") scale(" + (born * (1 - 0.35 * flow)).toFixed(4) + ")");
    plain.setAttribute("opacity", (1 - flow).toFixed(3));
    s1.setAttribute("opacity", flow.toFixed(3)); s2.setAttribute("opacity", flow.toFixed(3));
    var k = (0.7 + 0.3 * flow) * (1 - 0.08 * Math.sin(Math.PI * sp));   // the two dip a little in size while they divide
    // each star's path is a curve that passes side by side (d1 out from the middle) halfway, and ends at its place in the logo
    var bz = 2 * sp * (1 - sp), sq = sp * sp;
    var x1 = bz * (-2 * d1 - 0.5 * a[0]) + sq * a[0], y1 = sq * a[1], x2 = bz * (2 * d1 - 0.5 * b[0]) + sq * b[0], y2 = sq * b[1];
    // the second star is born already half a turn round, as it sits in the logo (the star looks much the same either way up)
    var r1 = -14 * (1 - flow), r2 = r1 + 180;
    goo(1 - seg(t, T.crisp));
    // the reveal: the S opens onto the page, the view pushes into it, and the stars slide apart along V
    var p = seg(t, T.reveal), q = seg(t, T.pull);
    var z = Math.pow(ZM, 0.3 * p + 0.7 * p * p) * (1 + 0.06 * t / T.reveal[0]);   // with a slow drift toward you from the start
    var sep = q * q * q * 0.6 * Math.sqrt(W * W + H * H);
    var c1 = [C[0] + z * x1 - V[0] * sep, C[1] + z * y1 - V[1] * sep], c2 = [C[0] + z * x2 + V[0] * sep, C[1] + z * y2 + V[1] * sep];
    place(s1, c1[0], c1[1], r1, k * z);
    place(s2, c2[0], c2[1], r2, k * z);
    // the first split, like a cell dividing: a liquid bridge between the two that fills out the middle, then thins to a
    // neck and snaps
    // it reaches into both, leans with the stars (19° off upright), grows as they part, then pinches end to end
    var f = sine(clamp(sp / 0.16)) * (1 - sine(clamp((sp - 0.16) / 0.28))), u = L * k * z, mx = (c1[0] + c2[0]) / 2, my = (c1[1] + c2[1]) / 2;
    bridge.setAttribute("rx", (0.5 * Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + 0.03 * u).toFixed(1));
    bridge.setAttribute("ry", (0.36 * u * Math.pow(f, 0.8)).toFixed(1));
    bridge.setAttribute("transform", "translate(" + mx.toFixed(1) + " " + my.toFixed(1) + ") skewX(-19.4)");   // leaning with the stars, its length still level between them
    // the window: the first star's side of the S moves with it, the other side (the same points turned half a turn) with the other
    var rad = r1 * Math.PI / 180, cs = Math.cos(rad) * k * z * L, sn = Math.sin(rad) * k * z * L, A = [], B = [];
    for (var i = 0; i < EDGE.length; i++) {
      var u = EDGE[i][0] - CA[0], v = EDGE[i][1] - CA[1], ox = cs * u - sn * v, oy = sn * u + cs * v;
      A.push([c1[0] + ox, c1[1] + oy]); B.push([c2[0] - ox, c2[1] - oy]);
    }
    // the two ends curve in toward the middle, like the stars' own sides, rather than cutting straight across
    var m = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2];
    function end(P, Q) { var x = (P[0] + Q[0]) / 2, y = (P[1] + Q[1]) / 2; return "Q" + xy([x + 0.4 * (m[0] - x), y + 0.4 * (m[1] - y)]) + " " + xy(Q); }
    function xy(P) { return P[0].toFixed(1) + "," + P[1].toFixed(1); }
    hole.setAttribute("d", "M" + A.map(xy).join("L") + end(A[A.length - 1], B[0]) + "L" + B.map(xy).join("L") + end(B[B.length - 1], A[0]) + "Z");
    hole.setAttribute("fill-opacity", seg(t, T.hole).toFixed(3));
    el.style.opacity = (1 - seg(t, T.fade)).toFixed(3);
  }
  function frame(now) {
    if (ended) return;
    if (!t0) t0 = now;
    var t = now - t0;
    if (skipped && t < T.reveal[0]) { t0 = now - T.reveal[0]; t = T.reveal[0]; skipped = false; }   // straight to the reveal
    draw(Math.min(t, T.reveal[1]));
    if (t >= T.reveal[1]) finish(); else requestAnimationFrame(frame);
  }
  function finish() {
    if (ended) return;
    ended = true; clearTimeout(safety);
    if (el) el.remove();
    root.classList.remove("intro-on", "intro-play");
    removeEventListener("keydown", skip);
    remember();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();
