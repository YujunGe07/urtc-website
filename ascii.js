/* ==========================================================================
   Stanford URTC — ASCII fields (space-western theme: cream ink, a cardinal-red wake)
   Ported from the original site's assets/js/ascii.js. Changed: the ink, the haze colour and the font,
   plus a new "wind" scene: the air streaming off the galloping rider in the homepage hero.
   Draws a live field of characters into every <canvas data-ascii="scene">.

   Scenes (the original site's terrain, contour, race, poster and speaker scenes are gone; see branch v1)
     wind      Air streaming off a galloping rider; scrolling down whips it faster
     glyph     Just the shape from data-shape-from, set in characters (the Format card icons)

   Canvas attributes
     data-seed="23"          Any number gives a different landscape
     data-word-from="#id"    Set that element's text in characters, exactly where it sits.
                             Its [data-ascii-run] children are drawn one by one, each in its
                             own font; data-ascii-run="accent" runs are drawn in cardinal.
                             The host gets .has-ascii-word, so CSS can hide the real text.
     data-intensity="0.7"    Overall brightness, 0–1
     data-shape-from="#id"   An SVG <symbol> whose paths are set in characters, centred (glyph scene)
    data-shape-scale="0.78" How much of the canvas the shape spans (leave room around it for the wake to fade)
     data-cell="7"           Character size in px, for small canvases (default: from the width), set bold
     data-ascii-ink="dark"   Dark characters, for a bright plate
     data-track="#id"        Wind scene: the element the trail streams off (followed every frame)

   The pointer leaves a flowing wake: a ragged, comet-like trail that drags the lines
   along with it, brightens what it passes and turns it cardinal. With reduced motion,
   one still frame is drawn and nothing moves. The host is the closest [data-ascii-host].
   ========================================================================== */
(function () {
  "use strict";

  var canvases = document.querySelectorAll("canvas[data-ascii]");
  if (!canvases.length || !window.requestAnimationFrame) return;

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var MONO = '"Geist Mono", ui-monospace, Menlo, Consolas, monospace';
  var IDLE_MS = { wind: 33, glyph: 50 };   // frame spacing when nothing is moving it; the pointer or a gust brings it to full rate
  var WAKE = 9;            // points in the pointer's wake
  var WAKE_MS = 45;        // a new point every this many ms
  var WAKE_PX = 38;        // reach of each point
  var scrollBoost = 0;     // the wind scene speeds up while the page scrolls down, then settles

  // Ink: five warm creams, a dim cardinal, cardinal, then a hot core for the sheen
  var STYLES = [
    "rgba(244, 234, 216, 0.13)",
    "rgba(244, 234, 216, 0.24)",
    "rgba(244, 234, 216, 0.4)",
    "rgba(244, 234, 216, 0.62)",
    "rgba(244, 234, 216, 0.9)",
    "rgba(229, 56, 59, 0.55)",
    "#e5383b",
    "#ffd6d2"
  ];
  // Dark ink, for a shape that sits on a bright plate (data-ascii-ink="dark")
  var INK_DARK = [
    "rgba(6, 8, 13, 0.2)",
    "rgba(6, 8, 13, 0.35)",
    "rgba(6, 8, 13, 0.55)",
    "rgba(6, 8, 13, 0.75)",
    "rgba(6, 8, 13, 0.92)",
    "rgba(229, 56, 59, 0.55)",
    "#e5383b",
    "#ffd6d2"
  ];
  var DIM = 5, ACCENT = 6, HOT = 7;
  var RAMP = codes(" .:-=+*#%@");
  var DENSE = codes("#@%&");
  var GLYPHS = codes("#%&*+=-:/\\<>01");
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });
  var SPACE = 32, DOT = 46, COLON = 58, TILDE = 126, EQUALS = 61, DASH = 45, UNDER = 95, SLASH = 47, BACK = 92, BAR = 124, BANG = 33, CARET = 94, HASH = 35, ZERO = 48, ONE = 49;

  /* ---------------------------------------------------------------------- */
  /* Helpers                                                                 */
  /* ---------------------------------------------------------------------- */
  function codes(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }
  function slice(list) { return Array.prototype.slice.call(list); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  // Integer hash -> [0, 1). Same inputs, same output, every frame.
  function hash(a, b) {
    var h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function glyph(i, k) { return GLYPHS[(hash(i, k) * GLYPHS.length) | 0]; }

  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  // Seeded 2-D value noise with smoothstep interpolation
  function makeNoise(seed) {
    var rand = rng(seed);
    var perm = new Uint8Array(512), vals = new Float32Array(256);
    var i, j, t;
    for (i = 0; i < 256; i++) { perm[i] = i; vals[i] = rand(); }
    for (i = 255; i > 0; i--) { j = (rand() * (i + 1)) | 0; t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    for (i = 0; i < 256; i++) perm[i + 256] = perm[i];
    return function (x, y) {
      var x0 = Math.floor(x), y0 = Math.floor(y);
      var fx = x - x0, fy = y - y0;
      var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      var xi = x0 & 255, yi = y0 & 255, xj = (xi + 1) & 255, yj = (yi + 1) & 255;
      var a = vals[perm[perm[xi] + yi]], b = vals[perm[perm[xj] + yi]];
      var c = vals[perm[perm[xi] + yj]], d = vals[perm[perm[xj] + yj]];
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
  }
  function glow(ctx, x, y, r, alpha) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(229, 56, 59, " + alpha.toFixed(3) + ")");
    g.addColorStop(1, "rgba(229, 56, 59, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function debounce(fn, ms) {
    var id;
    return function () { clearTimeout(id); id = setTimeout(fn, ms); };
  }

  /* ---------------------------------------------------------------------- */
  /* Field                                                                   */
  /* ---------------------------------------------------------------------- */
  function Field(canvas) {
    var intensity = parseFloat(canvas.getAttribute("data-intensity"));
    var from = canvas.getAttribute("data-word-from");
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.host = canvas.closest("[data-ascii-host]") || canvas.parentElement;
    this.scene = canvas.getAttribute("data-ascii");
    if (!(this.scene in IDLE_MS)) this.scene = "glyph";
    this.seed = parseInt(canvas.getAttribute("data-seed"), 10) || 7;
    this.wordFrom = from ? document.querySelector(from) : null;
    var shape = canvas.getAttribute("data-shape-from");
    this.shapeFrom = shape ? document.querySelector(shape) : null;
    this.shapeScale = parseFloat(canvas.getAttribute("data-shape-scale")) || 0.78;
    this.cell = parseInt(canvas.getAttribute("data-cell"), 10) || 0;
    this.styles = canvas.getAttribute("data-ascii-ink") === "dark" ? INK_DARK : STYLES;
    var track = canvas.getAttribute("data-track");
    this.trackEl = track ? document.querySelector(track) : null;
    this.intensity = isNaN(intensity) ? 1 : intensity;
    this.noise = makeNoise(this.seed);
    this.t = (this.seed % 97) * 1.7;   // each seed starts somewhere different
    this.lens = { x: -9999, y: -9999, tx: -9999, ty: -9999, s: 0, ts: 0, vx: 0, vy: 0 };
    this.wake = [];
    this.wakeClock = 0;
    this.pts = [];
    this.intro = reduceMotion ? 1 : 0;
    this.visible = true;
    this.ready = false;
    this.wait = 0;
    this.tick = 0;
    this.cost = 0;
    this.sizeBump = 0;
    this.bind();
  }

  Field.prototype.resize = function () {
    var w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return false;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var size = (this.cell || clamp(Math.round(w / 116), 9, 13)) + this.sizeBump;
    // Same size as before: keep the buffers and the canvas, just re-measure the layout below
    if (w !== this.w || h !== this.h || dpr !== this.dpr || size !== this.size) {
      this.w = w;
      this.h = h;
      this.dpr = dpr;
      this.size = size;
      this.canvas.width = Math.round(w * dpr);     // this resets the context, so set the font after
      this.canvas.height = Math.round(h * dpr);
      this.ctx.font = (this.cell ? "600 " : "400 ") + size + "px " + MONO;   // small cells read better bold
      this.ctx.textBaseline = "top";
      this.cw = this.ctx.measureText("M").width || size * 0.6;
      this.ch = Math.round(size * 1.3);
      this.cols = Math.ceil(w / this.cw);
      this.rows = Math.ceil(h / this.ch);

      var n = this.cols * this.rows;
      this.chars = new Uint16Array(n);
      this.bright = new Float32Array(n);
      this.acc = new Float32Array(n);
      this.jitter = new Float32Array(n);
      for (var i = 0; i < n; i++) this.jitter[i] = hash(i, this.seed);
      this.bufs = STYLES.map(function () { return new Uint16Array(this.cols).fill(SPACE); }, this);
      this.used = new Uint8Array(STYLES.length);
    }
    this.buildMask();
    return true;
  };

  // Set the source element's text on an offscreen canvas at the same place and size,
  // then sample its coverage at every cell. Accent runs are painted red, the rest blue,
  // so each cell also knows whether it belongs to an accent run.
  Field.prototype.buildMask = function () {
    this.mask = null;
    if (!this.wordFrom && !this.shapeFrom) return;
    var runs = this.wordFrom ? this.wordFrom.querySelectorAll("[data-ascii-run]") : [];
    if (this.wordFrom && !runs.length) runs = [this.wordFrom];
    var k = 0.5;
    var mw = Math.max(8, Math.round(this.w * k)), mh = Math.max(8, Math.round(this.h * k));
    var cv = document.createElement("canvas");
    cv.width = mw;
    cv.height = mh;
    var g = cv.getContext("2d");
    var box = this.canvas.getBoundingClientRect();
    g.textBaseline = "alphabetic";

    for (var e = 0; e < runs.length; e++) {
      var run = runs[e], text = run.textContent.trim(), rect = run.getBoundingClientRect();
      if (!text || !rect.width) continue;
      var cs = getComputedStyle(run);
      // A heavier cut than the page shows, so the strokes survive at character resolution
      var face = cs.fontStyle === "italic" ? "italic 600 " : "500 ";
      var fs = parseFloat(cs.fontSize) * k;
      var bw = rect.width * k;
      g.font = face + fs + "px " + cs.fontFamily;
      var m = g.measureText(text);
      if (m.width > bw) {
        fs *= bw / m.width;
        g.font = face + fs + "px " + cs.fontFamily;
        m = g.measureText(text);
      }
      var x = (rect.left - box.left) * k + (bw - m.width) / 2;
      var top = (rect.top - box.top) * k;
      var y = m.fontBoundingBoxAscent
        ? top + m.fontBoundingBoxAscent + (rect.height * k - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2
        : top + (rect.height * k + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      g.fillStyle = run.getAttribute("data-ascii-run") === "accent" ? "rgb(255, 0, 0)" : "rgb(0, 0, 255)";
      g.fillText(text, x, y);
    }

    // A shape: the symbol's paths, centred and scaled to most of the canvas height
    if (this.shapeFrom) {
      var vb = (this.shapeFrom.getAttribute("viewBox") || "0 0 16 16").split(/[\s,]+/).map(Number);
      var s = (Math.min(mw, mh) * this.shapeScale) / Math.max(vb[2], vb[3]);
      g.setTransform(s, 0, 0, s, (mw - vb[2] * s) / 2 - vb[0] * s, (mh - vb[3] * s) / 2 - vb[1] * s);
      g.fillStyle = "rgb(0, 0, 255)";
      slice(this.shapeFrom.querySelectorAll("path")).forEach(function (p) { g.fill(new Path2D(p.getAttribute("d"))); });
      g.setTransform(1, 0, 0, 1, 0, 0);
    }

    var data = g.getImageData(0, 0, mw, mh).data;
    var cols = this.cols, rows = this.rows, n = cols * rows;
    var mask = new Float32Array(n), accent = new Uint8Array(n), halo = new Float32Array(n);
    var r, c, i;
    for (r = 0; r < rows; r++) {
      var py = Math.min(mh - 1, Math.floor((r + 0.5) * this.ch * k));
      for (c = 0; c < cols; c++) {
        var px = Math.min(mw - 1, Math.floor((c + 0.5) * this.cw * k));
        var o = (py * mw + px) * 4;
        i = r * cols + c;
        mask[i] = data[o + 3] / 255;
        if (mask[i] > 0 && data[o] > data[o + 2]) accent[i] = 1;
      }
    }
    // The halo: a one-cell outline around the letters, kept clear of the landscape
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        var v = 0;
        for (var dr = -1; dr <= 1; dr++) {
          var rr = r + dr;
          if (rr < 0 || rr >= rows) continue;
          for (var dc = -2; dc <= 2; dc++) {
            var cc = c + dc;
            if (cc >= 0 && cc < cols && mask[rr * cols + cc] > v) v = mask[rr * cols + cc];
          }
        }
        halo[r * cols + c] = v;
      }
    }
    this.mask = mask;
    this.maskAccent = accent;
    this.halo = halo;
    this.host.classList.add(this.shapeFrom ? "has-ascii-shape" : "has-ascii-word");
  };

  Field.prototype.bind = function () {
    var self = this, host = this.host, lens = this.lens;
    host.addEventListener("pointermove", function (e) {
      var r = self.canvas.getBoundingClientRect();
      self.cx = e.clientX; self.cy = e.clientY;   // kept so a scroll can tell where the pointer now is (rescroll)
      lens.tx = e.clientX - r.left;
      lens.ty = e.clientY - r.top;
      if (lens.s < 0.02) { lens.x = lens.tx; lens.y = lens.ty; }   // appear under the pointer, don't sweep in
      lens.ts = e.pointerType === "mouse" ? 1 : 0.7;
      wake();
    }, { passive: true });
    host.addEventListener("pointerleave", function () { lens.ts = 0; });
    host.addEventListener("pointerup", function (e) {
      if (e.pointerType !== "mouse") lens.ts = 0;
    });
  };

  // Scrolling moves the art under a still pointer without any pointer event: follow the pointer if it is
  // still over the art, and let the wake fade out if the art has scrolled out from under it.
  Field.prototype.rescroll = function () {
    var lens = this.lens;
    if (lens.ts === 0 || this.cx == null) return;
    var r = this.canvas.getBoundingClientRect();
    // the wind gallops off with the rider as the page scrolls, so its wake always lets go of a still pointer
    if (this.scene === "wind" || this.cx < r.left || this.cx > r.right || this.cy < r.top || this.cy > r.bottom) lens.ts = 0;
    else { lens.tx = this.cx - r.left; lens.ty = this.cy - r.top; }
  };

  Field.prototype.busy = function () {
    return this.lens.s > 0 || this.lens.ts > 0 || this.pts.length > 0 || this.intro < 1 || (this.scene === "wind" && scrollBoost > 0.05);
  };

  /* The pointer's wake ---------------------------------------------------- */
  // The head eases after the pointer; every few ms it drops a point that lingers and fades,
  // carrying the speed it had. Together they make a ragged, flowing trail rather than a circle.
  Field.prototype.stepWake = function (dt) {
    var lens = this.lens, wakeList = this.wake, sec = Math.max(dt, 1) / 1000, k, p;
    var ox = lens.x, oy = lens.y;
    lens.x += (lens.tx - lens.x) * (1 - Math.exp(-dt / 80));
    lens.y += (lens.ty - lens.y) * (1 - Math.exp(-dt / 80));
    lens.s += (lens.ts - lens.s) * (1 - Math.exp(-dt / 240));
    if (lens.s < 0.002 && lens.ts === 0) lens.s = 0;
    lens.vx += (clamp((lens.x - ox) / sec, -3000, 3000) - lens.vx) * 0.35;
    lens.vy += (clamp((lens.y - oy) / sec, -3000, 3000) - lens.vy) * 0.35;

    this.wakeClock += dt;
    if (!wakeList.length || this.wakeClock > WAKE_MS) {
      this.wakeClock = 0;
      wakeList.unshift({ x: lens.x, y: lens.y, vx: lens.vx, vy: lens.vy, life: lens.s });
      if (wakeList.length > WAKE) wakeList.length = WAKE;
    } else {
      p = wakeList[0];
      p.x = lens.x; p.y = lens.y; p.vx = lens.vx; p.vy = lens.vy; p.life = lens.s;
    }
    var fade = Math.exp(-dt / 260);
    for (k = 1; k < wakeList.length; k++) wakeList[k].life *= fade;

    // The points this frame's drawing uses, each a soft blob that widens as it ages
    var pts = this.pts = [];
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (k = 0; k < wakeList.length; k++) {
      p = wakeList[k];
      var w = p.life * (1 - k / (WAKE + 2));
      if (w < 0.01) continue;
      var sig = WAKE_PX * (0.7 + (0.6 * k) / WAKE);
      pts.push({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, w: w, inv: 1 / (2 * sig * sig) });
      minX = Math.min(minX, p.x - sig * 2.6); maxX = Math.max(maxX, p.x + sig * 2.6);
      minY = Math.min(minY, p.y - sig * 2.6); maxY = Math.max(maxY, p.y + sig * 2.6);
    }
    this.box = [minX, maxX, minY, maxY];
  };

  // How strongly the wake touches (px, py), 0–1. Also leaves, in this.fx/fy/fyc,
  // the wake's local velocity (px/s) and the height of the wake there (px).
  Field.prototype.touch = function (px, py) {
    var pts = this.pts, b = this.box;
    if (!pts.length || px < b[0] || px > b[1] || py < b[2] || py > b[3]) return 0;
    var I = 0, fx = 0, fy = 0, cy = 0;
    for (var k = 0; k < pts.length; k++) {
      var p = pts[k], dx = px - p.x, dy = py - p.y;
      var g = p.w * Math.exp(-(dx * dx + dy * dy) * p.inv);
      I += g; fx += g * p.vx; fy += g * p.vy; cy += g * p.y;
    }
    if (I < 0.004) return 0;
    this.fx = fx;
    this.fy = fy;
    this.fyc = cy / I;
    // Ragged, drifting edges instead of a clean circle
    I *= 0.4 + 1.2 * this.noise(px * 0.011 + this.t * 0.4, py * 0.011 - this.t * 0.3);
    return I > 1 ? 1 : I;
  };

  Field.prototype.step = function (dt) {
    this.stepWake(dt);
    this.t += (dt / 1000) * (this.scene === "wind" ? 1 + 0.75 * Math.min(1, scrollBoost) : 1);   // a gust tops out at 1.75x
    this.intro = Math.min(1, this.intro + dt / 1500);
    this.tick++;
    this.draw();
  };

  Field.prototype.draw = function () {
    var t0 = performance.now();
    this.chars.fill(SPACE);
    this.bright.fill(0);
    this.acc.fill(0);
    if (this.scene === "wind") this.wind();   // glyph draws only the shape, which post() sets from the mask
    this.post();
    this.render();

    // If frames cost too much on this device, draw bigger characters (fewer cells)
    this.cost = this.cost * 0.9 + (performance.now() - t0) * 0.1;
    if (!reduceMotion && this.tick > 40 && this.cost > 11 && this.sizeBump < 4) {
      this.sizeBump++;
      this.cost = 5;
      this.resize();
    }
  };

  /* Scene: wind streaming off a galloping rider --------------------------- */
  // The rider gallops left, so the air streams off his back to the right (data-track names him):
  // a comet-shaped cone of streaks that widens and thins out behind him, with dust in the gaps.
  // Scrolling down whips it faster (scrollBoost); the pointer's wake drags it, as in every scene.
  Field.prototype.wind = function () {
    var cols = this.cols, rows = this.rows, cw = this.cw, ch = this.ch;
    var n = this.noise, t = this.t, chars = this.chars, bright = this.bright, acc = this.acc;
    var awake = this.pts.length > 0, tick = this.tick;
    // Where the trail starts (his back) and how big it is, from the rider's box this frame,
    // so the wind stays on him while he moves with the scroll and the canvas stays put
    var ox = 0, oy = this.h * 0.42, len = this.w, tall = this.h;
    if (this.trackEl) {
      var rr = this.trackEl.getBoundingClientRect(), cb = this.canvas.getBoundingClientRect();
      ox = rr.left - cb.left + rr.width * 0.52;
      oy = rr.top - cb.top + rr.height * 0.42;
      len = rr.width * 2.3;
      tall = rr.height * 1.2;
    }
    var STREAK = [DASH, DASH, EQUALS, TILDE, UNDER, DASH, EQUALS];
    for (var r = 0, i = 0; r < rows; r++) {
      var py = (r + 0.5) * ch, yN = (py - oy) / tall;
      if (yN < -0.6 || yN > 0.6) { i += cols; continue; }
      for (var c = 0; c < cols; c++, i++) {
        var px = (c + 0.5) * cw, xN = (px - ox) / len;
        if (xN < 0 || xN > 1) continue;
        var spread = 0.1 + 0.34 * xN;                     // the cone opens up behind the rider
        var env = Math.exp(-(yN * yN) / (2 * spread * spread)) * smooth(0, 0.04, xN) * (1 - smooth(0.55, 1, xN));
        if (env < 0.03) continue;
        var u = px / 140 - t * 2.2, v = py / 18;           // long horizontal streaks drifting away from him
        var I = 0;
        if (awake) {
          I = this.touch(px, py);
          if (I > 0.003) { u -= this.fx * 0.0016 * I; v -= this.fy * 0.012 * I; }
        }
        var wob = (n(u * 0.35 + 4.1, v * 0.2 - t * 0.3) - 0.5) * 1.2;   // gusts bend up and down
        var s = (n(u, v + wob) * 0.75 + n(u * 2.7 + 9.3, v * 1.6 + 2.1) * 0.25) * env + I * 0.35;
        if (s < 0.36) {
          if (s > 0.18 && hash(i, (tick >> 1) + ((t * 3) | 0)) < 0.05 * env) { chars[i] = DOT; bright[i] = 0.3 * env; }
          continue;
        }
        var dv = n(u, v + wob + 0.18) - n(u, v + wob - 0.18);   // where a gust curls, slant it
        chars[i] = dv > 0.22 ? BACK : dv < -0.22 ? SLASH : STREAK[(hash(c, r) * STREAK.length) | 0];
        bright[i] = Math.min(1, 0.36 + (s - 0.36) * 2.1);
        if (xN < 0.3 && s > 0.64 && hash(i, 7) < 0.35) acc[i] = 0.75;   // red-hot right behind him
      }
    }
  };

  /* Shared pass: the wordmark, the wake and the entrance ------------------- */
  Field.prototype.post = function () {
    var cols = this.cols, rows = this.rows, cw = this.cw, ch = this.ch;
    var chars = this.chars, bright = this.bright, acc = this.acc, jitter = this.jitter;
    var mask = this.mask, halo = this.halo, maskAccent = this.maskAccent, intro = this.intro, k = this.intensity;
    var awake = this.pts.length > 0;
    var tick = this.tick;
    // Every few seconds a sheen sweeps across the wordmark
    var sweep = (((this.t * 0.11) % 1.6) - 0.3) * (cols + rows);

    for (var r = 0, i = 0; r < rows; r++) {
      var py = (r + 0.5) * ch;
      for (var c = 0; c < cols; c++, i++) {
        var code = chars[i], b = bright[i], a = acc[i];
        var la = awake ? this.touch((c + 0.5) * cw, py) : 0;
        var m = mask ? mask[i] : 0;

        if (m > 0.4) {
          code = m > 0.82 ? DENSE[(jitter[i] * DENSE.length) | 0] : RAMP[3 + Math.floor((m - 0.4) * 9.5)];
          b = 0.62 + 0.38 * m;
          a = maskAccent[i] ? 0.9 : 0;
          if (m > 0.6 && Math.abs(c + r * 0.7 - sweep) < 2.5) { a = 1; b = 1; }
          if (la > 0.3) code = glyph(i, tick);    // letters scramble in the wake
          if (la > a) a = la;
        } else {
          if (halo && halo[i] > 0.4) { b *= 0.2; a *= 0.2; }   // a clear outline keeps the letters crisp
          if (la > 0.02) {
            if (code === SPACE && la > BAYER[((r & 3) << 2) | (c & 3)] * 1.9 + 0.22) {
              code = hash(i, (tick >> 2) + ((jitter[i] * 50) | 0)) < 0.5 ? ZERO : ONE;   // the wake shows data underneath
              b = 0.18;
            }
            b = Math.min(1, b + la * 0.35);
            if (la > a) a = la;
          }
        }

        if (intro < 1 && code !== SPACE) {
          var vis = clamp((intro * 1.4 - jitter[i]) * 5, 0, 1);
          b *= vis;
          if (vis > 0 && vis < 1) code = glyph(i, tick);   // characters decode into place
        }

        chars[i] = code;
        bright[i] = b * k;
        acc[i] = a;
      }
    }
  };

  /* Draw: one fillText per row per ink, so thousands of cells cost a few hundred calls */
  Field.prototype.render = function () {
    var ctx = this.ctx, cols = this.cols, rows = this.rows, ch = this.ch;
    var chars = this.chars, bright = this.bright, acc = this.acc, bufs = this.bufs, used = this.used;
    var L, r, c;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    // A soft cardinal haze along the wake, strongest at its head
    for (var p = 0; p < this.pts.length && p < 6; p++) {
      var pt = this.pts[p];
      glow(ctx, pt.x, pt.y, WAKE_PX * (1.3 + p * 0.15), 0.07 * pt.w);
    }

    var yOff = Math.round((ch - this.size) / 2);

    for (r = 0; r < rows; r++) {
      var base = r * cols;
      for (c = 0; c < cols; c++) {
        var i = base + c, code = chars[i];
        if (code === SPACE) continue;
        var b = bright[i];
        if (b < 0.035) continue;
        var a = acc[i];
        if (a > 0.95 && b > 0.85) L = HOT;
        else if (a > 0.5) L = b > 0.42 ? ACCENT : DIM;
        else if (a > 0.22) L = DIM;
        else L = b < 0.17 ? 0 : b < 0.3 ? 1 : b < 0.48 ? 2 : b < 0.7 ? 3 : 4;
        bufs[L][c] = code;
        used[L] = 1;
      }
      for (L = 0; L < bufs.length; L++) {
        if (!used[L]) continue;
        ctx.fillStyle = this.styles[L];
        ctx.fillText(String.fromCharCode.apply(null, bufs[L]), 0, r * ch + yOff);
        bufs[L].fill(SPACE);
        used[L] = 0;
      }
    }
  };

  /* ---------------------------------------------------------------------- */
  /* One animation loop for every field on the page                          */
  /* ---------------------------------------------------------------------- */
  var fields = [];
  var running = false, lastNow = 0;

  function loop(now) {
    var dt = lastNow ? Math.min(250, now - lastNow) : 16;   // slow frames still move time on
    scrollBoost *= Math.exp(-dt / 450);
    var any = false;
    lastNow = now;
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (!f.ready || !f.visible) continue;
      any = true;
      f.wait += dt;
      if (f.wait < (f.busy() ? 0 : IDLE_MS[f.scene])) continue;
      f.step(f.wait);
      f.wait = 0;
    }
    if (any && !document.hidden) requestAnimationFrame(loop);
    else running = false;
  }

  function wake() {
    if (running || reduceMotion) return;
    running = true;
    lastNow = 0;
    requestAnimationFrame(loop);
  }

  function measureAll(list) {
    (list || fields).forEach(function (f) {
      f.ready = f.resize();
      if (reduceMotion && f.ready) f.draw();
    });
    wake();
  }

  function start() {
    measureAll();
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) { entry.target._asciiField.visible = entry.isIntersecting; });
        wake();
      }, { rootMargin: "80px 0px" });
      fields.forEach(function (f) { io.observe(f.canvas); });
    }
    var pending = [];
    var flush = debounce(function () { var list = pending; pending = []; measureAll(list); }, 150);
    var remeasure = function (list) {
      (list || fields).forEach(function (f) { if (pending.indexOf(f) < 0) pending.push(f); });
      flush();
    };
    var remeasureAll = function () { remeasure(); };
    if ("ResizeObserver" in window) {
      var ro = new ResizeObserver(function (entries) {
        remeasure(entries.map(function (entry) { return entry.target._asciiField; }));
      });
      fields.forEach(function (f) { ro.observe(f.canvas); });
    } else {
      window.addEventListener("resize", remeasureAll);
    }
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", remeasureAll);
    // Entrance animations move the copy a little; re-measure the wordmark once they settle
    setTimeout(remeasureAll, 1500);
    document.addEventListener("visibilitychange", wake);
    // Scrolling down gusts the wind: the faster the scroll, the stronger the gust
    var lastY = window.scrollY, lastT = performance.now();
    window.addEventListener("scroll", function () {
      var now = performance.now(), y = window.scrollY, v = (y - lastY) / Math.max(16, now - lastT);
      lastY = y; lastT = now;
      if (v > 0) scrollBoost = Math.min(3, scrollBoost + v * 0.9);
      fields.forEach(function (f) { f.rescroll(); });
      wake();
    }, { passive: true });
  }

  canvases.forEach(function (canvas) {
    var f = new Field(canvas);
    canvas._asciiField = f;
    fields.push(f);
  });

  // Measuring needs the faces loaded; don't wait more than a moment for them
  var fontsLoaded = document.fonts && document.fonts.load
    ? Promise.all([
        document.fonts.load('400 13px "Geist Mono"'),
        document.fonts.load('800 48px "Big Shoulders Display"')
      ]).catch(function () {})
    : Promise.resolve();
  Promise.race([fontsLoaded, new Promise(function (done) { setTimeout(done, 1200); })]).then(start);
})();
