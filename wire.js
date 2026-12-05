/* Stanford URTC: wireframe land for <canvas data-wire> (the footer).
   A grid draped over rolling hills, seen in perspective and drifting slowly toward you. The pointer lifts the
   mesh a little where it passes. Strips are drawn far to near; each one first erases the lines it hides
   (destination-out), so the footer's glow behind the canvas still shows through the mesh.
   With reduced motion it draws one still frame. Optional data-seed picks the hills. */
(function () {
  "use strict";
  var canvases = document.querySelectorAll("canvas[data-wire]");
  if (!canvases.length || !window.requestAnimationFrame) return;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 2D value noise, 0..1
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

  function Wire(canvas) {
    var g = canvas.getContext("2d"), n = noise(+canvas.getAttribute("data-seed") || 7);
    var host = canvas.closest("footer") || canvas.parentElement;
    var w = 0, h = 0, dpr = 1, drift = 0, visible = true, raf = 0, last = 0, lastDraw = 0;
    var px = -1e4, py = -1e4, lift = 0, liftTo = 0, ink = null;

    function hill(x, z) {
      return n(x * 0.8 + 31.7, z * 0.8 + 5.3) * 0.6 + n(x * 1.9 + 3.1, z * 1.9 + 17.9) * 0.3 + n(x * 4.1, z * 4.1) * 0.1;
    }

    function draw() {
      if (!w || !h) return;
      var HY = h * 0.06, CAM = 0.5, F = (h - HY) * 1.08 / CAM, D = 40 / F, Z0 = 1, Z1 = 8;
      var half = w / 2 / F * 1.06, rows = [], z, i, j, k;
      for (z = Z0 - drift % D; z < Z1; z += D) {
        var lo = Math.floor(-half * z / D), pts = [];
        for (i = lo; i <= -lo; i++) {
          var x = i * D, sx = w / 2 + F * x / z, sy = HY + F * (CAM - 0.22 * hill(x, z + drift)) / z;
          if (lift > 0.01) { var dx = sx - px, dy = sy - py; sy -= lift * 14 * Math.exp(-(dx * dx + dy * dy) / 7000); }
          pts.push(sx, sy);
        }
        rows.push({ lo: lo, pts: pts, z: z });
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, w, h);
      g.lineWidth = 1;
      g.lineJoin = "round";
      g.strokeStyle = ink;
      for (k = rows.length - 2; k >= -1; k--) {
        var far = rows[k + 1], near = k >= 0 ? rows[k] : null, s = near ? (near.lo - far.lo) * 2 : 0;
        if (near) {   // erase whatever this strip hides
          g.globalCompositeOperation = "destination-out";
          g.globalAlpha = 1;
          g.beginPath();
          for (j = 0; j < near.pts.length; j += 2) g.lineTo(far.pts[s + j], far.pts[s + j + 1]);
          for (j = near.pts.length - 2; j >= 0; j -= 2) g.lineTo(near.pts[j], near.pts[j + 1]);
          g.fill();
          g.globalCompositeOperation = "source-over";
        }
        var t = (far.z - Z0) / (Z1 - Z0);
        g.globalAlpha = 0.06 + 0.5 * Math.pow(1 - t, 1.4) * Math.min(1, (Z1 - far.z) * 2);   // dim with distance
        g.beginPath();
        for (j = 0; j < far.pts.length; j += 2) g.lineTo(far.pts[j], far.pts[j + 1]);
        if (near) for (j = 0; j < near.pts.length; j += 2) { g.moveTo(far.pts[s + j], far.pts[s + j + 1]); g.lineTo(near.pts[j], near.pts[j + 1]); }
        g.stroke();
      }
    }

    function frame(now) {
      raf = 0;
      if (!visible || reduce) return;
      var dt = last ? Math.min(100, now - last) : 16;
      last = now;
      drift += dt * 0.00009;   // the land comes toward you slowly
      lift += (liftTo - lift) * Math.min(1, dt / 140);
      if (now - lastDraw > 32 || lift > 0.01) { draw(); lastDraw = now; }   // 30 fps unless the pointer is lifting it
      raf = requestAnimationFrame(frame);
    }
    function run() { if (!raf && visible && !reduce) { last = 0; raf = requestAnimationFrame(frame); } }

    function resize() {
      var r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ink = g.createLinearGradient(0, 0, 0, h);   // pale up top, warming toward the glow at the bottom
      ink.addColorStop(0, "#E9DED6");
      ink.addColorStop(1, "#FFB4A0");
      draw();
    }

    if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
    else { addEventListener("resize", resize); resize(); }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; run(); }, { rootMargin: "60px 0px" }).observe(canvas);
    }
    if (!reduce) {
      host.addEventListener("pointermove", function (e) {
        var r = canvas.getBoundingClientRect();
        px = e.clientX - r.left; py = e.clientY - r.top; liftTo = 1;
      }, { passive: true });
      host.addEventListener("pointerleave", function () { liftTo = 0; });
    }
    run();
  }

  for (var i = 0; i < canvases.length; i++) Wire(canvases[i]);
})();
