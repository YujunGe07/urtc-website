/* Stanford URTC: the live hero (homepage).
   Redraws the buttes and canyon walls from images/mtn-mesh.json, which tools/build-mountains.py exports, so it is
   the same landscape as the baked images, with a slow swell rolling through the wireframe. Particles orbit along
   the planet's ring, hidden behind the planet and behind the far peaks.
   The canvases take the images' classes, so the CSS scroll parallax moves them exactly as it moved the images; each
   image is hidden only once its canvas has drawn. "Reduce motion" keeps the still
   images. It runs at 30 fps and pauses while the hero is off screen or the tab is hidden. */
(function () {
  "use strict";
  var pin = document.querySelector(".hero-pin");
  if (!pin || !window.fetch || !window.IntersectionObserver) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var DPR = Math.min(1.5, window.devicePixelRatio || 1);
  var FRAME = 1000 / 30;
  var SWELL = matchMedia("(max-width: 720px)").matches ? 0.012 : 0.0055;   // how far the land rises and falls, as a fraction of depth (a few viewBox units on screen; more on phones, where the hero is small and isn't pinned)

  fetch("images/mtn-mesh.json").then(function (r) { return r.json(); }).then(start, function () {});

  function start(data) {
    var parts = [layer("mid", data), layer("near", data), ring(data)];
    var visible = true, raf = 0, last = 0, t0 = performance.now();
    function frame(now) {
      raf = 0;
      if (!visible || document.hidden) return;
      if (now - last >= FRAME - 2) {
        last = now;
        for (var i = 0; i < parts.length; i++) parts[i].draw((now - t0) / 1000);
      }
      raf = requestAnimationFrame(frame);
    }
    function run() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); }
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; run(); }).observe(pin);
    document.addEventListener("visibilitychange", run);
    var resize = function () { parts.forEach(function (p) { p.size(); }); };
    if (window.ResizeObserver) new ResizeObserver(resize).observe(pin); else addEventListener("resize", resize);
    resize();
    run();
  }

  function radial(g, spec) {
    var gr = g.createRadialGradient(spec[0], spec[1], 0, spec[0], spec[1], spec[2]);
    spec[3].forEach(function (st) { gr.addColorStop(+st[0], st[1]); });
    return gr;
  }
  // object-fit: cover with object-position: 50% 100%, the way the baked images sit in the same box
  function cover(w, h, V) {
    var s = Math.max(w / V.W, h / V.H);
    return { s: s, x: (w - V.W * s) / 2, y: h - V.H * s };
  }

  /* One wireframe range, drawn like the build script draws it: strips far to near, each filled so it hides
     what is behind it, then stroked */
  function layer(name, data) {
    var V = data.view, L = data.layers[name];
    var img = pin.querySelector("img.layer-" + name);
    var cv = document.createElement("canvas");
    cv.className = "layer layer-" + name;
    cv.setAttribute("aria-hidden", "true");
    img.parentNode.insertBefore(cv, img);
    var g = cv.getContext("2d");

    var bin = atob(L.h), n = bin.length / 2, rows = L.rows, nr = rows.length;
    var HT = new Float32Array(n), X = new Float32Array(n), Z = new Float32Array(n), PX = new Float32Array(n), PY = new Float32Array(n);
    var off = [], i, r, c, k = 0;
    for (i = 0; i < n; i++) HT[i] = (bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8)) / 10000 - 1;
    for (r = 0; r < nr; r++) {
      off.push(k);
      for (c = 0; c < rows[r][1]; c++, k++) { X[k] = L.X0 + (rows[r][0] + c) * L.D; Z[k] = L.Z0 + r * L.D; }
    }
    var w = 0, h = 0, fill, lit, haze, floor, shown = false;

    function size() {
      var cs = getComputedStyle(cv);
      w = cv.clientWidth;
      h = cv.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);   // the near range carries ground below it as padding
      cv.width = Math.round(w * DPR);
      cv.height = Math.round(h * DPR);
      var m = cover(w, h, V);
      g.setTransform(DPR * m.s, 0, 0, DPR * m.s, DPR * m.x, DPR * m.y);   // from here on, draw in viewBox units
      g.lineWidth = 1.5;
      g.lineJoin = "round";
      fill = radial(g, L.fill);
      lit = radial(g, L.lit);
      if (L.haze) {   // the blurred glow along the buttes' feet, as a soft band
        var y = L.haze[1], ry = L.haze[3], a = L.haze[5], col = L.haze[4];
        haze = g.createLinearGradient(0, y - ry - 92, 0, y + ry + 92);
        haze.addColorStop(0, rgba(col, 0)); haze.addColorStop(0.35, rgba(col, a * 0.9));
        haze.addColorStop(0.5, rgba(col, a)); haze.addColorStop(0.65, rgba(col, a * 0.9)); haze.addColorStop(1, rgba(col, 0));
      }
      if (L.floor) {
        floor = g.createLinearGradient(0, L.floor, 0, V.H);
        floor.addColorStop(0, "rgba(6, 8, 13, 0)");
        floor.addColorStop(1, "#06080D");
      }
      draw(0);
    }

    function draw(t) {
      if (!w || !h) return;
      for (i = 0; i < n; i++) {
        var x = X[i], z = Z[i];
        var swell = SWELL * z * (Math.sin(x * 1.6 + z * 2.4 - t * 1.1) + 0.6 * Math.sin(x * 0.7 - z * 1.3 + t * 0.7));
        PX[i] = V.W / 2 + V.F * x / z;
        PY[i] = V.HY - V.F * (HT[i] + swell - V.CAM) / z;
      }
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      g.restore();

      g.fillStyle = fill;   // the ground in front of the nearest row
      g.beginPath();
      for (c = 0; c < rows[0][1]; c++) g.lineTo(PX[c], PY[c]);
      g.lineTo(V.W * 2, V.H + 10); g.lineTo(-V.W, V.H + 10);
      g.fill();

      g.strokeStyle = lit;
      for (r = nr - 2; r >= 0; r--) {
        var fo = off[r + 1], no = off[r], nc = rows[r][1], fc = rows[r + 1][1], sh = fo + rows[r][0] - rows[r + 1][0];
        g.beginPath();
        for (c = 0; c < nc; c++) g.lineTo(PX[sh + c], PY[sh + c]);
        for (c = nc - 1; c >= 0; c--) g.lineTo(PX[no + c], PY[no + c]);
        g.fill();
        g.globalAlpha = L.op[0] + (L.op[1] - L.op[0]) * r / (nr - 1);
        g.beginPath();
        for (c = 0; c < fc; c++) g.lineTo(PX[fo + c], PY[fo + c]);
        for (c = 0; c < nc; c++) { g.moveTo(PX[sh + c], PY[sh + c]); g.lineTo(PX[no + c], PY[no + c]); }
        g.stroke();
        g.globalAlpha = 1;
      }
      g.globalAlpha = L.op[0];
      g.beginPath();
      for (c = 0; c < rows[0][1]; c++) g.lineTo(PX[c], PY[c]);
      g.stroke();
      g.globalAlpha = 1;

      if (haze) { g.fillStyle = haze; g.fillRect(-V.W, L.haze[1] - L.haze[3] - 92, V.W * 3, (L.haze[3] + 92) * 2); }
      if (floor) { g.fillStyle = floor; g.fillRect(-V.W, L.floor, V.W * 3, V.H - L.floor + 10); }
      if (!shown) { shown = true; img.style.display = "none"; }   // one full-screen layer in place of the other, never both
    }
    return { size: size, draw: draw };
  }

  /* Particles orbiting along the ring, in a canvas only as big as the ring. The baked ring stays underneath. */
  function ring(data) {
    var V = data.view, R = data.ring, top = data.farTop;
    var back = pin.querySelector("img.layer-back");
    var cv = document.createElement("canvas");
    cv.className = "hero-ring";
    cv.setAttribute("aria-hidden", "true");
    back.parentNode.insertBefore(cv, back.nextSibling);
    var g = cv.getContext("2d");
    var tc = Math.cos(R.tilt * Math.PI / 180), ts = Math.sin(R.tilt * Math.PI / 180);
    var hw = Math.hypot(R.rx * tc, R.ry * ts) * 1.06, hh = Math.hypot(R.rx * ts, R.ry * tc) * 1.06;
    var bx = R.cx - hw, by = R.cy - hh;
    var seed = 7, P = [], i;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (i = 0; i < 240; i++) {
      var kk = 0.78 + 0.25 * rnd();
      P.push({ k: kk, a: rnd() * Math.PI * 2, w: 1 + rnd() * 1.6, sp: 0.07 * Math.pow(kk, -1.5) * (0.85 + 0.3 * rnd()) });   // inner ones faster
    }
    var w = 0;

    function size() {
      // the back image's own box (on phones it's shorter than the hero and set a little low, so more of the land shows)
      var ox = back.offsetLeft, oy = back.offsetTop, m = cover(back.offsetWidth, back.offsetHeight, V);
      w = 2 * hw * m.s;
      var hgt = 2 * hh * m.s;
      cv.style.left = ox + m.x + bx * m.s + "px";
      cv.style.top = oy + m.y + by * m.s + "px";
      cv.style.width = w + "px";
      cv.style.height = hgt + "px";
      cv.width = Math.round(w * DPR);
      cv.height = Math.round(hgt * DPR);
      g.setTransform(DPR * m.s, 0, 0, DPR * m.s, -bx * DPR * m.s, -by * DPR * m.s);   // viewBox units
      g.lineCap = "round";
      g.strokeStyle = "#FFE0C6";
      draw(0);
    }

    function at(p, a) {
      var lx = R.rx * p.k * Math.cos(a), ly = R.ry * p.k * Math.sin(a);
      return [R.cx + lx * tc - ly * ts, R.cy + lx * ts + ly * tc, lx, ly];
    }
    // behind the planet (the far half of the ring, inside the disk and its glowing rim) or behind the far peaks
    function hidden(q) {
      var dx = q[0] - R.cx, dy = q[1] - R.cy;
      if (q[3] < 0 && dx * dx + dy * dy < (R.r + 6) * (R.r + 6)) return true;
      return q[1] > top[Math.max(0, Math.min(top.length - 1, Math.round(q[0] / 8)))] - 3;
    }
    function draw(t) {
      if (!w) return;
      g.clearRect(bx - 10, by - 10, hw * 2 + 20, hh * 2 + 20);
      for (i = 0; i < P.length; i++) {
        var p = P[i], a = p.a + t * p.sp, q = at(p, a), x = q[0], y = q[1], tail = at(p, a - 0.035);
        if (hidden(q) || hidden(tail)) continue;   // the whole streak shows only once it is clear of the planet and the peaks
        g.globalAlpha = 0.18 + 0.6 * (q[2] / (R.rx * p.k) + 1) / 2;   // lit from the right, like the bands
        g.lineWidth = p.w;
        g.beginPath(); g.moveTo(tail[0], tail[1]); g.lineTo(x, y); g.stroke();
      }
      g.globalAlpha = 1;
    }
    return { size: size, draw: draw };
  }

  function rgba(hex, a) {
    var v = parseInt(hex.slice(1), 16);
    return "rgba(" + (v >> 16) + "," + ((v >> 8) & 255) + "," + (v & 255) + "," + a + ")";
  }
})();
