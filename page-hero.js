/* Stanford URTC: the inner pages' heroes (<section class="page-hero" data-scene="...">).
   Every page gets its own live wireframe land and its own planet, always on the right, drawn the homepage's way
   (coral lines over dark filled ground, a deep blue sky down to the fire in the valley) in three canvases:
     .ph-sky   the sky, its glow, a few stars and the planet (redrawn only on resize)
     .ph-far   the far land, behind the page's title
     .ph-near  the near land, in front of the title and filled solid, so when the scroll parallax in style.css lifts
               it ("page heroes"), the title sinks out of sight behind the mountains.
   The land drifts slowly sideways, as if riding past, with a slow swell rolling through it. 30 fps, paused off screen
   and in hidden tabs; with "reduce motion" on it draws one still frame. Without JS the section's CSS sky and the
   title remain. Scenes: the SCENES table below (land shape, planet, sky and glow, drift). */
(function () {
  "use strict";
  var hero = document.querySelector(".page-hero[data-scene]");
  if (!hero || !window.requestAnimationFrame) return;
  var sky = hero.querySelector(".ph-sky"), far = hero.querySelector(".ph-far"), near = hero.querySelector(".ph-near");
  if (!sky || !far || !near || !sky.getContext) return;

  var SCENES = {   // top: the sky's colour overhead; glow: where the fire sits across the screen and how bright; speed: world units/s (sign = direction)
    about:     { seed: 3,  land: "dunes",   planet: "giant",    top: "#34506E", glow: [0.34, 1],    speed: 0.05 },
    submit:    { seed: 11, land: "peaks",   planet: "crescent", top: "#2B4262", glow: [0.42, 1.2],  speed: -0.06 },
    sponsors:  { seed: 23, land: "mesas",   planet: "moon",     top: "#3A5A7C", glow: [0.4, 0.75],  speed: 0.045 },
    volunteer: { seed: 37, land: "ridges",  planet: "twin",     top: "#2C3F5E", glow: [0.3, 1],     speed: -0.05 },
    contact:   { seed: 51, land: "craters", planet: "eclipse",  top: "#1F2E48", glow: [0.38, 0.85], speed: 0.04 }
  };
  var S = SCENES[hero.getAttribute("data-scene")];
  if (!S) return;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var DPR = Math.min(1.5, window.devicePixelRatio || 1), FRAME = 1000 / 30;
  var CAM = 0.3, Z0 = 0.36, ZS = 2.6, Z1 = 14, RATIO = 1.045;   // eye height; nearest row (below the near canvas' foot), the near/far split, the horizon's edge; row spacing

  // 2D value noise, 0..1 (as in wire.js)
  function noise(seed) {
    var p = [], v = [], r = seed, i, j, t;
    function next() { r = (r * 16807) % 2147483647; return r; }
    for (i = 0; i < 256; i++) { p[i] = i; v[i] = next() / 2147483647; }
    for (i = 255; i > 0; i--) { j = next() % (i + 1); t = p[i]; p[i] = p[j]; p[j] = t; }
    p = p.concat(p);
    return function (x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), tx = x - xi, ty = y - yi;
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty); xi &= 255; yi &= 255;
      var a = v[p[p[xi] + yi]], b = v[p[p[xi + 1] + yi]], c = v[p[p[xi] + yi + 1]], d = v[p[p[xi + 1] + yi + 1]];
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
  }
  var n = noise(S.seed);
  function sm(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function terrace(v, steps, sharp) { var s = v * steps, i = Math.floor(s); return Math.min(1, (i + sm(1 - sharp, 1, s - i)) / steps); }
  function fbm(x, z, ridged, oct) {
    var s = 0, a = 1, f = 1, tot = 0;
    for (var o = 0; o < (oct || 4); o++) {
      var v = n(x * f + 17.3, z * f + 3.1);
      if (ridged) { v = 1 - Math.abs(2 * v - 1); v *= v; }
      s += v * a; tot += a; a *= 0.5; f *= 2.03;
    }
    return s / tot;
  }
  function hash(i, j) { var s = Math.sin(i * 127.1 + j * 311.7 + S.seed * 74.7) * 43758.5453; return s - Math.floor(s); }
  function band(z, c, w) { var d = (z - c) / w; return Math.exp(-d * d); }
  // craters on a grid of cells, each with one crater somewhere inside: a shallow bowl and a raised rim
  function craters(x, z, cell) {
    var i0 = Math.floor(x / cell), j0 = Math.floor(z / cell), h = 0;
    for (var i = i0 - 1; i <= i0 + 1; i++) for (var j = j0 - 1; j <= j0 + 1; j++) {
      var cx = (i + 0.2 + 0.6 * hash(i, j)) * cell, cz = (j + 0.2 + 0.6 * hash(j, i)) * cell, R = cell * (0.16 + 0.24 * hash(i + 7, j - 3));
      var d = Math.sqrt((x - cx) * (x - cx) + (z - cz) * (z - cz)) / R;
      if (d < 1) h -= 0.5 * R * (1 - d * d);
      var e = (d - 1) / 0.28; h += 0.32 * R * Math.exp(-e * e);
    }
    return h;
  }

  // Heights above the valley floor (the camera is CAM up). Each land keeps a low near layer (z < ZS, in front of
  // the title) and builds its big shapes further out with up(): a rise that reaches E of the hero's height above the
  // ground on screen, whatever its depth, so the far shapes always leave the sky (and the planet) open.
  function up(z, E) { return z * E / 1.2; }
  var LANDS = {
    dunes: function (x, z, t) {   // rolling sand with wind ripples drifting across, soft rounded hills out to the horizon
      var sand = sm(0.6, 1.2, z) * (0.1 + 0.2 * fbm(x * 0.8, z * 1.1, false, 3) + 0.12 * sm(1.5, 2.3, z) * n(x * 0.7 + 9, 5.5));
      var ripple = 0.022 * sm(0.6, 1.2, z) * Math.sin(x * 5 + z * 2.2 + n(x * 0.5, z * 0.5) * 4 - t * 0.9);
      return sand + ripple + up(z, sm(2.4, 4, z) * (0.015 + 0.2 * Math.pow(fbm(x * 0.22 + 4, z * 0.22, false, 3), 1.5)));
    },
    peaks: function (x, z) {   // rocky foothills, then jagged ridged summits
      var foot = sm(0.7, 1.3, z) * (0.08 + 0.32 * fbm(x * 1.2, z * 1.2, true, 3));
      return foot + up(z, sm(2.5, 4.5, z) * (0.01 + 0.36 * fbm(x * 0.4 + 5, z * 0.4, true, 5)));
    },
    mesas: function (x, z) {   // flat-topped mesas in stepped tiers, a far range behind them
      var low = sm(0.7, 1.2, z) * (0.1 + 0.05 * fbm(x * 2, z * 2, false, 2) + 0.18 * terrace(sm(0.5, 0.62, fbm(x * 0.9 + 7, z * 0.9, false, 3)), 2, 0.3));
      var mesa = sm(2.4, 3.1, z) * 0.19 * terrace(sm(0.44, 0.6, fbm(x * 0.4 + 2.3, z * 0.4, false, 3)), 3, 0.25);
      var range = sm(7, 10, z) * (0.04 + 0.22 * fbm(x * 0.35, z * 0.35, true, 4));
      return low + up(z, Math.max(mesa, range));
    },
    ridges: function (x, z) {   // range behind range, each its own ridgeline
      var h = sm(0.7, 1.3, z) * (0.1 + 0.1 * fbm(x * 1.4, z * 1.4, false, 2)) + 0.2 * band(z, 2.05, 0.32) * (0.4 + 0.6 * n(x * 0.6, 1.1));
      var C = [3.4, 5.2, 7.6, 11], E = [0.07, 0.12, 0.18, 0.26], e = 0;
      for (var k = 0; k < 4; k++) e = Math.max(e, E[k] * band(z, C[k], 0.13 * C[k]) * (0.3 + 0.7 * fbm(x * 0.9 / Math.sqrt(C[k]) + C[k] * 3, C[k], true, 4)));
      return h + up(z, e);
    },
    craters: function (x, z) {   // a cratered plain, volcanoes further out
      var plain = sm(0.6, 1.1, z) * (0.14 + 0.05 * n(x * 2, z * 2)) + (z < 4.5 ? craters(x, z, 0.9) * sm(0.6, 1.1, z) : 0) + (z > 2.6 ? sm(2.6, 4, z) * craters(x, z, 2.4) : 0);   // each field only where it shows
      var i = Math.round(x / 7), cx = i * 7 + 2.4 * (hash(i, 1) - 0.5), cz = 8 + 2 * hash(i, 2);
      var d = Math.sqrt((x - cx) * (x - cx) + (z - cz) * (z - cz) * 0.6);
      var cone = Math.pow(Math.max(0, 1 - d / 2.6), 1.35) * (0.7 + 0.5 * hash(i, 3)) - Math.max(0, 1 - d / 0.42) * 0.2;
      return plain + up(z, Math.max(sm(3, 4.5, z) * 0.3 * Math.max(0, cone), z > 10 ? sm(10, 13, z) * (0.03 + 0.12 * fbm(x * 0.3, z * 0.3, true, 3)) : 0));
    }
  };
  var land = LANDS[S.land];

  var w = 0, H = 0, nh = 0, HY = 0, F = 0, gx = 0, rows = [], ks = 0, drift = 0;
  var gf = far.getContext("2d"), gn = near.getContext("2d"), gs = sky.getContext("2d");
  var farFill, farLit, nearFill, nearLit, skyFill;

  function radial(g, x, y, r, stops) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
    return gr;
  }
  function fit(cv, g, hgt) {
    cv.width = Math.round(w * DPR); cv.height = Math.round(hgt * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.lineJoin = "round"; g.lineWidth = 1;
  }

  function size() {
    w = hero.clientWidth; H = hero.clientHeight; nh = near.clientHeight;
    if (!w || !H) return;
    HY = H * 0.62; F = H * 1.2; gx = w * S.glow[0];
    fit(sky, gs, H); fit(far, gf, H); fit(near, gn, nh);
    // rows of the grid, spaced so they stay about as far apart on screen near and far; columns double their spacing
    // each time the depth doubles, so every far point also lies on the row in front of it
    var D = 40 * Z0 / F, half = w / 2 / F * 1.08;
    rows = []; ks = -1;
    for (var z = Z0; z < Z1; z *= RATIO) {
      var step = D * Math.pow(2, Math.max(0, Math.floor(Math.log(z / Z0) / Math.LN2)));
      var count = Math.ceil(2 * half * z / step) + 4;
      rows.push({ z: z, step: step, hz: half * z, i0: 0, m: 0, px: new Float32Array(count), py: new Float32Array(count) });
      if (ks < 0 && z >= ZS) ks = rows.length - 1;
    }
    farFill = radial(gf, gx, HY + H * 0.02, H * 1.3, [[0, "#5C1D1A"], [0.42, "#2A1316"], [1, "#110A0D"]]);
    farLit = radial(gf, gx, HY - H * 0.05, w * 0.62, [[0, "#FFD6B0"], [0.45, "#F09078"], [1, "#8E6467"]]);
    nearFill = radial(gn, w / 2, H * 0.72, w * 0.6, [[0, "#2A1312"], [0.5, "#140B0C"], [1, "#07080C"]]);
    nearLit = radial(gn, w / 2, H * 0.86, w * 0.6, [[0, "#FFB49A"], [0.45, "#D9604E"], [1, "#5E2E30"]]);
    drawSky();
    frame.t0 = frame.t0 || performance.now();
    draw((performance.now() - frame.t0) / 1000);
  }

  /* ---------- the sky ---------- */
  function rgba(hex, a) { var v = parseInt(hex.slice(1), 16); return "rgba(" + (v >> 16) + "," + ((v >> 8) & 255) + "," + (v & 255) + "," + a + ")"; }
  function soft(g, x, y, rx, ry, col, a) {   // a soft-edged ellipse of light
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    g.fillStyle = radial(g, 0, 0, rx, [[0, rgba(col, a)], [1, rgba(col, 0)]]);
    g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
  }
  function drawSky() {
    var g = gs, sk = g.createLinearGradient(0, 0, 0, H);
    sk.addColorStop(0, S.top); sk.addColorStop(0.45, "#283A52"); sk.addColorStop(0.7, "#231C26"); sk.addColorStop(1, "#0A0709");   // the homepage's dusk
    g.fillStyle = skyFill = sk; g.fillRect(0, 0, w, H);
    // stars, faint, high up
    var seed = S.seed * 977 + 1;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < Math.round(w / 9); i++) {
      var sx = rnd() * w, sy = Math.pow(rnd(), 1.6) * HY * 0.75, a = (0.12 + 0.5 * rnd()) * (1 - sy / HY);
      g.fillStyle = "rgba(240, 236, 228," + a.toFixed(3) + ")";
      g.fillRect(sx, sy, rnd() < 0.15 ? 1.6 : 1, rnd() < 0.15 ? 1.6 : 1);
    }
    // the fire in the valley, the sun's glow, high thin haze
    var k = S.glow[1];
    g.save(); g.translate(gx, HY + H * 0.14); g.scale(1, 0.42);
    g.fillStyle = radial(g, 0, 0, w * 0.6, [[0, rgba("#FF9A5A", Math.min(1, k))], [0.22, rgba("#C8141C", 0.95 * Math.min(1, k))], [0.58, rgba("#3B0B0E", 0.8)], [1, "rgba(10,7,9,0)"]]);
    g.fillRect(-w * 0.6, -w * 0.6, w * 1.2, w * 1.2); g.restore();
    soft(g, gx, HY + H * 0.13, H * 0.3, H * 0.3, "#FFC08A", 0.5 * k);
    soft(g, w * 0.25, H * 0.16, w * 0.32, H * 0.11, "#A9BCD6", 0.12);
    soft(g, w * 0.7, H * 0.22, w * 0.3, H * 0.1, "#CFDAE8", 0.07);
    PLANETS[S.planet](g);
  }

  /* ---------- the planets, all on the right, lit from below left by the fire ---------- */
  function place(scale) {   // centre and radius, kept clear of the title on narrow screens
    var r = Math.min(H * 0.17, w * 0.14) * scale;
    return { r: r, x: w - Math.max(w * 0.2, r * 1.35), y: H * 0.34 };   // low enough to sink a little behind the far land
  }
  function disc(g, P) { g.beginPath(); g.arc(P.x, P.y, P.r, 0, Math.PI * 2); }
  function night(g, P, a) {   // the side turned away from the fire, darkest at the upper right
    g.fillStyle = radial(g, P.x - P.r * 0.6, P.y + P.r * 0.5, P.r * 1.95, [[0, "rgba(8,10,20,0)"], [0.35, "rgba(8,10,20," + a * 0.15 + ")"], [0.62, "rgba(8,10,20," + a * 0.72 + ")"], [1, "rgba(8,10,20," + a + ")"]]);
    disc(g, P); g.fill();
  }
  function rim(g, P, col, a, wd, from, to) {   // a thin lit edge on the side facing the fire (lower left), or between from and to (in half turns)
    g.save(); g.strokeStyle = rgba(col, a); g.lineWidth = wd; g.lineCap = "round";
    g.beginPath(); g.arc(P.x, P.y, P.r - wd / 2, Math.PI * (from || 0.42), Math.PI * (to || 1.08)); g.stroke(); g.restore();
  }
  var PLANETS = {
    giant: function (g) {   // a banded gas giant in sea-glass and cream, with a storm
      var P = place(1.05);
      soft(g, P.x, P.y, P.r * 1.35, P.r * 1.35, "#9FC6BC", 0.16);
      g.save(); disc(g, P); g.clip();
      g.translate(P.x, P.y); g.rotate(-0.22);
      var cols = ["#D9CBB2", "#9FC6BC", "#6E918C", "#E3B994", "#4E6B6A", "#BFD9CF", "#A9766A", "#D7E4DC", "#6A8A85", "#E9D6BC"];
      for (var y = -P.r * 1.2, i = 0; y < P.r * 1.2; i++) {
        var hgt = P.r * (0.07 + 0.12 * hash(i, 4));
        g.fillStyle = cols[(i * 3 + Math.floor(hash(i, 9) * 4)) % cols.length];
        g.beginPath();
        for (var x = -P.r * 1.3; x <= P.r * 1.3; x += P.r / 10) g.lineTo(x, y + Math.sin(x / P.r * 3 + i) * P.r * 0.025);
        for (x = P.r * 1.3; x >= -P.r * 1.3; x -= P.r / 10) g.lineTo(x, y + hgt + Math.sin(x / P.r * 3 + i + 1) * P.r * 0.025);
        g.fill(); y += hgt;
      }
      g.fillStyle = "rgba(200, 87, 62, .8)"; g.beginPath(); g.ellipse(-P.r * 0.25, P.r * 0.32, P.r * 0.2, P.r * 0.11, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(255, 214, 190, .5)"; g.beginPath(); g.ellipse(-P.r * 0.25, P.r * 0.32, P.r * 0.11, P.r * 0.05, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(26, 20, 34, .3)"; g.fillRect(-P.r * 1.3, -P.r * 1.3, P.r * 2.6, P.r * 2.6);   // dusk light, not daylight
      g.restore();
      night(g, P, 0.92); rim(g, P, "#FFE0C6", 0.5, 2.5);
    },
    crescent: function (g) {   // a huge dark world just catching the fire on its lower left, its air glowing along the edge
      var P = place(1.5);
      soft(g, P.x - P.r * 0.3, P.y + P.r * 0.3, P.r * 1.5, P.r * 1.5, "#E8492E", 0.22);
      g.save(); disc(g, P); g.clip();
      g.fillStyle = radial(g, P.x - P.r * 0.95, P.y - P.r * 0.05, P.r * 1.6, [[0, "#FFB08A"], [0.25, "#E0482E"], [0.5, "#5A1418"], [1, "#160C16"]]); g.fillRect(P.x - P.r, P.y - P.r, P.r * 2, P.r * 2);
      g.fillStyle = radial(g, P.x + P.r * 0.26, P.y - P.r * 0.06, P.r * 1.02, [[0, "rgba(14,12,22,1)"], [0.9, "rgba(14,12,22,.97)"], [1, "rgba(14,12,22,0)"]]);   // the shadow that leaves the crescent
      g.fillRect(P.x - P.r, P.y - P.r, P.r * 2, P.r * 2);
      g.restore();
      rim(g, P, "#FFD0B0", 0.8, 3, 0.62, 1.32); rim(g, P, "#FF7A50", 0.35, 9, 0.62, 1.32);   // lit from the left, above the peaks
    },
    moon: function (g) {   // a moon shaded pixel by pixel, lit from the fire below left: dark seas, fine grain, craters with lit
      // rims and shadowed floors, two young craters throwing bright rays, and the dark side just visible in cool reflected light
      var P = place(0.9), R = Math.ceil(P.r * DPR), size = R * 2, i;
      soft(g, P.x, P.y, P.r * 1.7, P.r * 1.7, "#DCE4F0", 0.12);
      var cv = document.createElement("canvas"); cv.width = cv.height = size;
      var c = cv.getContext("2d"), img = c.createImageData(size, size), d = img.data;
      var Lx = -0.62, Ly = 0.38, Lz = 0.69;   // toward the light: left, a little below, toward us
      var C = [];
      for (i = 0; i < 46; i++) { var ang = hash(i, 51) * 6.283, rr = Math.sqrt(hash(i, 52)) * 0.95; C.push([Math.cos(ang) * rr, Math.sin(ang) * rr, 0.022 + 0.12 * Math.pow(hash(i, 53), 3)]); }
      var rays = [[-0.32, 0.46, 0.045, 1.3], [0.38, -0.18, 0.035, 4.1]];   // x, y, radius, twist
      for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
        var px = (x + 0.5) / R - 1, py = (y + 0.5) / R - 1, q = px * px + py * py;
        if (q > 1) continue;
        var nz = Math.sqrt(1 - q), tx = 0, ty = 0;
        var alb = 0.8 - 0.3 * sm(0.5, 0.6, fbm(px * 1.5 + 3, py * 1.5 + 1, false, 4)) + 0.07 * (n(px * 9, py * 9) - 0.5) + 0.05 * (n(px * 23 + 5, py * 23) - 0.5);
        for (i = 0; i < C.length; i++) {
          var dx = px - C[i][0], dy = py - C[i][1], cr = C[i][2];
          if (dx > cr * 1.4 || dx < -cr * 1.4 || dy > cr * 1.4 || dy < -cr * 1.4) continue;
          var dd = Math.sqrt(dx * dx + dy * dy) / cr;
          if (dd >= 1.4 || dd === 0) continue;
          var ux = dx / (dd * cr), uy = dy / (dd * cr), k;
          if (dd < 1) { k = 0.95 * dd; tx -= ux * k; ty -= uy * k; alb -= 0.03; }   // the bowl slopes down to the floor
          else { k = 0.75 * (1.4 - dd) / 0.4; tx += ux * k; ty += uy * k; alb += 0.06 * (1.4 - dd) / 0.4; }   // the rim slopes away
        }
        for (i = 0; i < 2; i++) {
          var rx = px - rays[i][0], ry = py - rays[i][1], rd = Math.sqrt(rx * rx + ry * ry), rc = rays[i][2];
          if (rd > rc * 7) continue;
          var th = Math.atan2(ry, rx), fall = 1 - rd / (rc * 7);
          alb += (0.14 * (Math.pow(0.5 + 0.5 * Math.sin(th * 11 + rays[i][3]), 16) + Math.pow(0.5 + 0.5 * Math.sin(th * 7 + rays[i][3] * 2), 22)) * fall + 0.12 * Math.exp(-Math.pow(rd / rc - 1.5, 2))) * (rd > rc ? 1 : 0.4);
        }
        var mx = px + tx * 0.42, my = py + ty * 0.42, mz = nz, ml = Math.sqrt(mx * mx + my * my + mz * mz);
        var lam = (mx * Lx + my * Ly + mz * Lz) / ml;
        var lit = sm(-0.06, 0.22, lam) * (0.3 + 0.7 * Math.max(0, lam)) * (0.84 + 0.16 * nz);
        var es = 0.09 * (1 - sm(-0.06, 0.22, lam)) * alb;   // the dark side, faintly
        var o = (y * size + x) * 4, v = alb * lit * 255;
        d[o] = Math.min(255, v * 1.02 + es * 120); d[o + 1] = Math.min(255, v * 0.95 + es * 140); d[o + 2] = Math.min(255, v * 0.86 + es * 190);
        d[o + 3] = Math.min(255, Math.max(0, (1 - Math.sqrt(q)) * R * 1.4) * 255);   // a smooth edge
      }
      c.putImageData(img, 0, 0);
      g.fillStyle = skyFill; disc(g, P); g.fill();   // the moon hides the stars behind it
      g.save(); g.globalCompositeOperation = "lighter";   // its light adds to the sky, so the dark side is the sky's own colour
      g.drawImage(cv, P.x - P.r, P.y - P.r, P.r * 2, P.r * 2); g.restore();
    },
    twin: function (g) {   // a rust-red world with a small sea-glass moon passing in front, its orbit traced faintly
      var P = place(0.95), M = { x: P.x - P.r * 1.5, y: P.y + P.r * 0.62, r: P.r * 0.3 };
      soft(g, P.x, P.y, P.r * 1.4, P.r * 1.4, "#E5383B", 0.16);
      g.save(); g.translate(P.x, P.y); g.rotate(-0.38); g.strokeStyle = "rgba(255, 214, 190, .16)"; g.lineWidth = 1;
      g.beginPath(); g.ellipse(0, 0, P.r * 1.75, P.r * 0.42, 0, Math.PI, Math.PI * 2); g.stroke(); g.restore();   // the far half, behind it
      g.save(); disc(g, P); g.clip();
      g.fillStyle = radial(g, P.x - P.r * 0.45, P.y + P.r * 0.4, P.r * 1.5, [[0, "#F3A46A"], [0.3, "#C24A36"], [0.62, "#6A1A22"], [1, "#24101C"]]); g.fillRect(P.x - P.r, P.y - P.r, P.r * 2, P.r * 2);
      g.translate(P.x, P.y); g.rotate(0.3);
      for (var i = 0; i < 7; i++) { g.fillStyle = i % 2 ? "rgba(255, 190, 150, .1)" : "rgba(40, 10, 20, .22)"; g.fillRect(-P.r, -P.r + i * P.r * 0.29 + hash(i, 5) * P.r * 0.1, P.r * 2, P.r * (0.06 + 0.1 * hash(i, 6))); }
      g.restore();
      night(g, P, 0.85); rim(g, P, "#FFC6A0", 0.6, 2.5);
      g.save(); g.translate(P.x, P.y); g.rotate(-0.38); g.strokeStyle = "rgba(255, 214, 190, .22)"; g.lineWidth = 1;
      g.beginPath(); g.ellipse(0, 0, P.r * 1.75, P.r * 0.42, 0, 0, Math.PI); g.stroke(); g.restore();   // the near half, in front
      g.fillStyle = radial(g, M.x - M.r * 0.4, M.y + M.r * 0.4, M.r * 1.5, [[0, "#D7EDE6"], [0.45, "#7FA8A0"], [1, "#16262A"]]); disc(g, M); g.fill();
    },
    eclipse: function (g) {   // a black disc in front of its sun: corona, streamers and one bright bead
      var P = place(0.8), i;
      g.save(); g.globalCompositeOperation = "lighter";
      soft(g, P.x, P.y, P.r * 3, P.r * 3, "#E5383B", 0.18);
      soft(g, P.x, P.y, P.r * 1.9, P.r * 1.9, "#FFB27A", 0.5);
      for (i = 0; i < 70; i++) {   // streamers
        var a = hash(i, 41) * Math.PI * 2, len = P.r * (0.5 + 1.6 * Math.pow(hash(i, 42), 2)), wd = 0.025 + 0.05 * hash(i, 43);
        g.fillStyle = radial(g, P.x, P.y, P.r + len, [[P.r / (P.r + len), "rgba(255, 226, 196, " + (0.1 + 0.16 * hash(i, 44)).toFixed(3) + ")"], [1, "rgba(255, 180, 130, 0)"]]);
        g.beginPath(); g.moveTo(P.x + Math.cos(a - wd) * P.r, P.y + Math.sin(a - wd) * P.r);
        g.lineTo(P.x + Math.cos(a) * (P.r + len), P.y + Math.sin(a) * (P.r + len));
        g.lineTo(P.x + Math.cos(a + wd) * P.r, P.y + Math.sin(a + wd) * P.r); g.fill();
      }
      g.restore();
      g.fillStyle = "#05060B"; disc(g, P); g.fill();
      g.strokeStyle = "rgba(255, 96, 80, .75)"; g.lineWidth = 2; disc(g, P); g.stroke();
      var bx = P.x + Math.cos(Math.PI * 0.78) * P.r, by = P.y + Math.sin(Math.PI * 0.78) * P.r;
      g.save(); g.globalCompositeOperation = "lighter";
      soft(g, bx, by, P.r * 0.55, P.r * 0.55, "#FFF1DC", 0.75); soft(g, bx, by, P.r * 0.14, P.r * 0.14, "#FFFFFF", 1);
      g.restore();
    }
  };

  /* ---------- the land ---------- */
  function project(t) {
    var sw = 0.0045 + (S.land === "dunes" ? 0.004 : 0);   // the swell, as on the homepage
    for (var k = 0; k < rows.length; k++) {
      var R = rows[k], z = R.z, i0 = Math.floor((drift - R.hz) / R.step) - 1, m = Math.min(R.px.length, Math.floor((drift + R.hz) / R.step) + 2 - i0);
      R.i0 = i0; R.m = m;
      for (var c = 0; c < m; c++) {
        var x = (i0 + c) * R.step;
        var h = land(x, z, t) + sw * z * (Math.sin(x * 1.6 + z * 2.4 - t * 1.1) + 0.6 * Math.sin(x * 0.7 - z * 1.3 + t * 0.7));
        R.px[c] = w / 2 + F * (x - drift) / z;
        R.py[c] = HY - F * (h - CAM) / z;
      }
    }
  }
  function line(g, R) { for (var c = 0; c < R.m; c++) g.lineTo(R.px[c], R.py[c]); }
  // strips far to near between rows a..b (indices into rows, a > b): each filled so it hides what's behind, then its far edge
  // and the lines running toward the viewer stroked
  function strips(g, a, b, fill, lit, op0, op1) {
    g.fillStyle = fill; g.strokeStyle = lit;
    for (var k = a - 1; k >= b; k--) {
      var Fr = rows[k + 1], Nr = rows[k], c;
      g.beginPath(); line(g, Fr);
      for (c = Nr.m - 1; c >= 0; c--) g.lineTo(Nr.px[c], Nr.py[c]);
      g.fill();
      g.globalAlpha = op0 + (op1 - op0) * (k - b) / Math.max(1, a - b);
      g.beginPath(); line(g, Fr);
      var ratio = Math.round(Fr.step / Nr.step);
      for (c = 0; c < Fr.m; c++) {
        var j = (Fr.i0 + c) * ratio - Nr.i0;
        if (j >= 0 && j < Nr.m) { g.moveTo(Fr.px[c], Fr.py[c]); g.lineTo(Nr.px[j], Nr.py[j]); }
      }
      g.stroke(); g.globalAlpha = 1;
    }
  }
  function ground(g, R, hgt, fill, lit, op) {   // everything in front of row R, down to the canvas' foot
    g.fillStyle = fill; g.beginPath(); line(g, R); g.lineTo(w + 40, hgt + 10); g.lineTo(-40, hgt + 10); g.fill();
    g.strokeStyle = lit; g.globalAlpha = op; g.beginPath(); line(g, R); g.stroke(); g.globalAlpha = 1;
  }
  function draw(t) {
    if (!w || !H || !rows.length) return;
    project(t);
    gf.clearRect(0, 0, w, H);
    strips(gf, rows.length - 1, ks, farFill, farLit, 0.72, 0.28);
    ground(gf, rows[ks], H, farFill, farLit, 0.72);
    gn.clearRect(0, 0, w, nh);
    strips(gn, ks, 0, nearFill, nearLit, 0.82, 0.62);
    ground(gn, rows[0], nh, nearFill, nearLit, 0.82);
  }

  var visible = true, raf = 0, last = 0;
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    if (now - last >= FRAME - 2) {
      var dt = last ? Math.min(100, now - last) : 0;
      last = now;
      drift += S.speed * dt / 1000;
      draw((now - frame.t0) / 1000);
    }
    raf = requestAnimationFrame(frame);
  }
  function run() { if (!reduce && !raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; run(); }).observe(hero);
  document.addEventListener("visibilitychange", run);
  if (window.ResizeObserver) new ResizeObserver(size).observe(hero); else addEventListener("resize", size);
  size();
  run();
})();
