/* Stanford URTC (styled site): the opening, once per visit.
   Loaded in <head> (not deferred), so it can cover the page before it first paints.

   A single plain star appears in the middle of a dark screen and stretches into two that stay joined point to point
   (one up and right, one down and left, leaning like the logo's top-left star, which is exactly that pair). That pair divides into two pairs side by side,
   breaking apart while still level, then the left pair rises and the right pair drops (easing in a little toward the
   middle) into their places. Only then do the four plain stars run together into the logo's two cut-out shapes. Then the hollow S between the stars becomes
   a window onto the page and the view pushes into it, the dark pushed out past the edges, and the stars slide apart.
   Every edge is hard: the window's edges sit just inside the stars, so only its two short ends at the logo's outer
   corners ever show (bowed gently outward), and those leave the screen first. The steps run in order, each handing on to the next
   without stopping, with a slow drift toward you underneath, and the push into the S starts gently and gathers speed
   to the end. About 1.5 seconds in all.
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
  // each logo star is two four-point stars, slanted 19° (top to the right), meeting point to point at a thin neck: an
  // upper one and a lower one. These are fitted to logo-star-a.png (96% and 92% overlap): each one's centre relative to
  // the logo star's centre, the reach of its top, right, bottom and left points, and how full each of its four sides is
  // (top-right, bottom-right, bottom-left, top-left), all in the logo's box. The inner points overlap a little, so the
  // two stay joined through the liquid filter.
  var UP = { x: 0.0758, y: -0.1771, t: 0.2105, r: 0.256, b: 0.2195, l: 0.255, c: [0.071, 0.063, 0.071, 0.059] },
      LO = { x: -0.0731, y: 0.2252, t: 0.235, r: 0.2225, b: 0.1946, l: 0.2665, c: [0.068, 0.01, 0.073, 0.063] },
      START = { x: 0, y: 0, t: 0.25, r: 0.25, b: 0.25, l: 0.25, c: [0.066, 0.066, 0.066, 0.066] }, SLANT = -19;
  function turn(P) { return { x: -P.x, y: -P.y, t: P.b, r: P.l, b: P.t, l: P.r, c: [P.c[2], P.c[3], P.c[0], P.c[1]] }; }   // half a turn: the other logo star's half
  var HALVES = [UP, LO], TURNED = [turn(LO), turn(UP)];
  function mixS(P, Q, f) {
    var o = { c: [] };
    ["x", "y", "t", "r", "b", "l"].forEach(function (k) { o[k] = P[k] + (Q[k] - P[k]) * f; });
    for (var i = 0; i < 4; i++) o.c.push(P.c[i] + (Q.c[i] - P.c[i]) * f);
    return o;
  }
  function starD(P) {   // a four-point star with sides curving in, its points t, r, b, l from the centre
    var c = P.c.map(function (v) { return v.toFixed(4); }), f = function (v) { return v.toFixed(4); };
    return "M0," + f(-P.t) + " C" + c[0] + ",-" + c[0] + " " + c[0] + ",-" + c[0] + " " + f(P.r) + ",0 C" + c[1] + "," + c[1] + " " + c[1] + "," + c[1] + " 0," + f(P.b) +
      " C-" + c[2] + "," + c[2] + " -" + c[2] + "," + c[2] + " " + f(-P.l) + ",0 C-" + c[3] + ",-" + c[3] + " -" + c[3] + ",-" + c[3] + " 0," + f(-P.t) + "Z";
  }
  var T = { born: 260, split: [300, 560], part: [540, 850], shift: [720, 1040], cut: [990, 1160], crisp: [1060, 1180],   // one star holds until 300
    reveal: [990, 1660], hole: [1180, 1290], pull: [1330, 1660], fade: [1590, 1660] };
  var PACE = 0.88;   // the times above are at full length; below 1 plays the whole opening faster, in proportion
  for (var key in T) T[key] = typeof T[key] === "number" ? T[key] * PACE : [T[key][0] * PACE, T[key][1] * PACE];
  var el, s1, s2, plains, blur, matrix, hole, W, H, C, L, V, ZM, t0 = 0, skipped = false, ended = false;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(t, r) { return clamp((t - r[0]) / (r[1] - r[0])); }
  function sine(p) { return (1 - Math.cos(Math.PI * p)) / 2; }   // eases in and out gently, so the overlapping steps hand on smoothly
  function out3(p) { return 1 - Math.pow(1 - p, 3); }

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
      '<g filter="url(#intro-goo)">' + Array(5).join('<path d="' + plainPath + '" fill="#000"/>') + star + star + "</g></svg>";
    document.body.appendChild(el);
    var imgs = el.querySelectorAll("image");
    s1 = imgs[0]; s2 = imgs[1]; plains = el.querySelectorAll("g path"); hole = el.querySelector("mask path");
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
    blur.setAttribute("stdDeviation", (0.016 * L * g).toFixed(2));   // just enough to join them briefly as they part
    matrix.setAttribute("values", "0 0 0 0 .961  0 0 0 0 .929  0 0 0 0 .886  0 0 0 " + (1 + 17 * g).toFixed(2) + " " + (-7 * g).toFixed(2));
  }
  function draw(t) {
    var a = [-0.1794 * L, -0.1324 * L], b = [0.1773 * L, 0.1302 * L], d1 = 0.27 * L;   // the stars' places in the logo, relative to its centre; how far each pulls out to the side
    var born = out3(clamp(t / T.born)), s0 = sine(seg(t, T.split)), px = sine(Math.pow(seg(t, T.part), 0.8)), py = sine(seg(t, T.shift));   // the sideways pull is off to a quick start, so they're joined only briefly
    var cut = sine(seg(t, T.cut));
    var k = (0.8 + 0.2 * s0) * (1 - 0.14 * Math.sin(Math.PI * clamp((t - T.part[0]) / (T.shift[1] - T.part[0]))));   // they dip in size while the pairs divide, so they come apart cleanly
    // the pairs: out to the sides, level (d1 each way), then up and down into the logo, coming in a little as they go
    var x1 = -d1 * px + (d1 + a[0]) * py, y1 = a[1] * py, x2 = d1 * px + (b[0] - d1) * py, y2 = b[1] * py;
    var r1 = 0, r2 = 180;   // the logo's two shapes: the second is the first turned half a turn
    s1.setAttribute("opacity", cut.toFixed(3)); s2.setAttribute("opacity", cut.toFixed(3));
    goo(1 - seg(t, T.crisp));
    // the reveal: the S opens onto the page, the view pushes into it, and the stars slide apart along V
    var p = seg(t, T.reveal), q = seg(t, T.pull);
    var z = Math.pow(ZM, 0.2 * p + 0.8 * p * p * p) * (1 + 0.06 * t / T.reveal[0]);   // with a slow drift toward you from the start
    var sep = q * q * q * 0.6 * Math.sqrt(W * W + H * H);
    var c1 = [C[0] + z * x1 - V[0] * sep, C[1] + z * y1 - V[1] * sep], c2 = [C[0] + z * x2 + V[0] * sep, C[1] + z * y2 + V[1] * sep];
    place(s1, c1[0], c1[1], r1, k * z);
    place(s2, c2[0], c2[1], r2, k * z);
    // the plain stars: one, which divides into a pair (s0); the second pair sits exactly on the first until the pairs
    // divide (the same shapes, so it can't show), and settles into the other shape's halves as it drops
    var u = k * z * L;
    for (var j = 0; j < 4; j++) {
      var sec = j > 1, c = sec ? c2 : c1, G = mixS(START, HALVES[j % 2], s0);
      if (sec) G = mixS(G, TURNED[j % 2], py);   // the second pair starts as a copy of the first, then becomes the other star's halves as it drops
      plains[j].setAttribute("d", starD(G));
      plains[j].setAttribute("transform", "translate(" + (c[0] + u * G.x).toFixed(2) + " " + (c[1] + u * G.y).toFixed(2) + ") rotate(" + (-30 * (1 - born)).toFixed(2) + ") skewX(" + (SLANT * s0).toFixed(2) + ") scale(" + (u * born).toFixed(3) + ")");
      plains[j].setAttribute("opacity", ((sec && t < T.part[0] ? 0 : 1) * (1 - cut)).toFixed(3));
    }
    // the window: the first star's side of the S moves with it, the other side (the same points turned half a turn) with the other
    var rad = r1 * Math.PI / 180, cs = Math.cos(rad) * k * z * L, sn = Math.sin(rad) * k * z * L, A = [], B = [];
    for (var i = 0; i < EDGE.length; i++) {
      var u = EDGE[i][0] - CA[0], v = EDGE[i][1] - CA[1], ox = cs * u - sn * v, oy = sn * u + cs * v;
      A.push([c1[0] + ox, c1[1] + oy]); B.push([c2[0] - ox, c2[1] - oy]);
    }
    // the two ends bow gently outward, rounding off the window between the stars' points rather than cutting across
    var m = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2];
    function end(P, Q) { var x = (P[0] + Q[0]) / 2, y = (P[1] + Q[1]) / 2; return "Q" + xy([x - 0.15 * (m[0] - x), y - 0.15 * (m[1] - y)]) + " " + xy(Q); }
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
